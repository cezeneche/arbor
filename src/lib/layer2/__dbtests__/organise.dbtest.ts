// Refocus 4C.7, against a real Postgres.
//
// Done when: an old document gains its typed facts, with its earlier records
// and hashes unchanged.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeRecordWithAuditEntry } from '../record-writer'
import { writeOrganisation, AlreadyOrganised, NotOrganisable } from '../confirm/organise'
import { documentIdentity } from '../confirm/identity'
import { factsFromConfirmed } from '../confirm/facts'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_or_${run}`
const userId = `usr_or_${run}`
const documentId = `doc_or_${run}`
const march = { start: new Date('2026-03-01T00:00:00Z'), end: new Date('2026-03-31T00:00:00Z') }

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Old Documents Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@or.test`, name: 'OR' } })
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: 'march-bill.pdf',
      fileType: 'application/pdf',
      documentType: 'ELECTRICITY_BILL',
      blobUrl: 'test://march-bill.pdf',
      submittedById: userId,
      status: 'ACCEPTED',
    },
  })
  // Saved the old way: a figure with a version-1 entry and no event.
  await runSerializable(tx =>
    writeRecordWithAuditEntry(tx, {
      entityId,
      domain: 'ENERGY',
      fieldName: 'total_consumption_kwh',
      value: 48250,
      unit: 'kwh',
      originalValue: 48250,
      originalUnit: 'kwh',
      periodStart: march.start,
      periodEnd: march.end,
      trustTier: 'A',
      extractionMethod: 'DOCUMENT_AI',
      submittedById: userId,
      documentId,
      sourceText: 'Total 48,250 kWh',
      confidenceScore: 0.96,
    }),
  )
})

afterAll(async () => {
  await prisma.$disconnect()
})

const values = new Map([
  ['meter_reference', 'MPAN 1200000000001'],
  ['invoice_number', 'SVE-778120'],
  ['supplier_name', 'Severn Valley Energy'],
  ['invoice_date', '02/04/2026'],
])

function organise() {
  const { facts } = factsFromConfirmed({
    confirmed: values,
    extracted: new Map(
      [...values].map(([k, v]) => [k, { rawValue: v, sourceText: `${k} ${v}`, confidenceScore: 0.95 }]),
    ),
    documentTier: 'A',
  })
  return runSerializable(tx =>
    writeOrganisation(tx, {
      documentId,
      entityId,
      userId,
      identity: documentIdentity('ELECTRICITY_BILL', values, march),
      facts,
      period: march,
    }),
  )
}

it('gives an old document its facts and event, leaving its records and hashes as they were', async () => {
  const before = await prisma.dataRecord.findMany({ where: { documentId }, orderBy: { id: 'asc' } })
  const entriesBefore = await prisma.auditEntry.findMany({
    where: { entityId },
    orderBy: { sequence: 'asc' },
  })

  await organise()

  const after = await prisma.dataRecord.findMany({ where: { documentId }, orderBy: { id: 'asc' } })
  expect(after).toEqual(before)
  expect(after[0].eventId).toBeNull()
  const entriesAfter = await prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } })
  expect(entriesAfter.slice(0, entriesBefore.length)).toEqual(entriesBefore)

  const facts = await prisma.fact.findMany({ where: { documentId, isActive: true } })
  expect(facts.map(f => f.name).sort()).toEqual([
    'invoice_date',
    'invoice_number',
    'meter_reference',
    'supplier_name',
  ])
  const event = await prisma.event.findFirstOrThrow({ where: { documentId } })
  expect(event.identity).toBe('meter:MPAN1200000000001|2026-03-01|2026-03-31')
})

it('refuses to organise the same document twice', async () => {
  await expect(organise()).rejects.toBeInstanceOf(AlreadyOrganised)
})

it('refuses a document that is not saved', async () => {
  await prisma.document.update({ where: { id: documentId }, data: { status: 'REVIEW_REQUIRED' } })
  await expect(organise()).rejects.toBeInstanceOf(NotOrganisable)
  await prisma.document.update({ where: { id: documentId }, data: { status: 'ACCEPTED' } })
})

it('leaves a chain that verifies, every entry matching its row', async () => {
  const [entries, records, events, facts] = await Promise.all([
    prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } }),
    prisma.dataRecord.findMany({ where: { entityId } }),
    prisma.event.findMany({ where: { entityId } }),
    prisma.fact.findMany({ where: { entityId } }),
  ])
  const chain = entries.map(e => ({ ...e, payload: e.payload as unknown as ChainPayload }))
  expect(verifyChain(chain)).toBe(true)
  const rows = {
    records: new Map(records.map(r => [r.id, r])),
    events: new Map(events.map(r => [r.id, r])),
    facts: new Map(facts.map(r => [r.id, r])),
  }
  expect(chain.flatMap(e => chainEntryProblems(e.eventType, e.payload, rows))).toEqual([])
})
