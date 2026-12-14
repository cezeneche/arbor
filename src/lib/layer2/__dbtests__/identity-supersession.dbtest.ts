// Refocus 4C.4, against a real Postgres, through the confirm write itself.
//
// Done when: cases 06 and 07 and two same-day receipts coexist, and a true
// correction still supersedes.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { prepareFields } from '../confirm/prepare'
import { documentIdentity } from '../confirm/identity'
import { findDuplicates, replacementsByField } from '../duplicate-check'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_id_${run}`
const userId = `usr_id_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: {
      id: entityId,
      legalName: 'Midland Precision Engineering Ltd',
      country: 'GB',
      sector: 'manufacturing',
    },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@id.test`, name: 'ID' } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

let docs = 0
async function document(documentType: string) {
  docs += 1
  const id = `doc_id_${run}_${docs}`
  await prisma.document.create({
    data: {
      id,
      entityId,
      fileName: `${id}.pdf`,
      fileType: 'application/pdf',
      documentType: documentType as never,
      blobUrl: `test://${id}`,
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  return id
}

/** Saves a document as the confirm route does: identity, duplicate question, write. */
async function confirm(
  documentType: string,
  context: Record<string, string>,
  field: { fieldName: string; value: string; unit: string; domain: string; start: string; end: string },
  onDuplicate?: 'replace' | 'keep_both',
) {
  const documentId = await document(documentType)
  const prepared = prepareFields([
    {
      fieldName: field.fieldName,
      confirmedValue: field.value,
      confirmedUnit: field.unit,
      domain: field.domain as never,
      periodStart: field.start,
      periodEnd: field.end,
      sourceText: `${field.value} ${field.unit}`,
      confidenceScore: 0.95,
    },
  ])
  const identity = documentIdentity(documentType, new Map(Object.entries(context)), {
    start: new Date(field.start),
    end: new Date(field.end),
  })
  const priorRows = await prisma.dataRecord.findMany({
    where: { entityId, isActive: true, fieldName: field.fieldName },
    include: { event: { select: { identity: true } } },
  })
  const duplicates = findDuplicates(
    prepared.map(p => ({
      fieldName: p.field.fieldName,
      domain: p.field.domain,
      periodStart: p.periodStart,
      periodEnd: p.periodEnd,
      identity: identity?.identity ?? null,
    })),
    priorRows.map(r => ({ ...r, identity: r.event?.identity ?? null })),
  )
  if (duplicates.length > 0 && !onDuplicate) return { asked: true as const, documentId }
  const written = await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType,
      cbamDocument: false,
      prepared,
      trustTier: 'A',
      onDuplicate,
      replacePriorIds: onDuplicate === 'replace' ? replacementsByField(duplicates) : new Map(),
      cbamHandoff: null,
      identity,
    }),
  )
  return { asked: false as const, documentId, recordIds: written.recordIds }
}

const march = { start: '2026-03-01T00:00:00.000Z', end: '2026-03-31T00:00:00.000Z' }
const kwh = (value: string) => ({
  fieldName: 'total_consumption_kwh',
  value,
  unit: 'kwh',
  domain: 'ENERGY',
  ...march,
})

it('saves cases 06 and 07, two sites’ bills for March, side by side without asking', async () => {
  const a = await confirm(
    'ELECTRICITY_BILL',
    { meter_reference: 'MPAN 1200000000001', invoice_number: 'SVE-778120' },
    kwh('48250'),
  )
  const b = await confirm(
    'ELECTRICITY_BILL',
    { meter_reference: 'MPAN 1200000000002', invoice_number: 'SVE-778121' },
    kwh('17905'),
  )
  expect(a.asked).toBe(false)
  expect(b.asked).toBe(false)
  const active = await prisma.dataRecord.findMany({
    where: { entityId, isActive: true, fieldName: 'total_consumption_kwh' },
    include: { event: true },
  })
  expect(active.map(r => r.originalValue).sort()).toEqual([17905, 48250])
  expect(new Set(active.map(r => r.event?.identity)).size).toBe(2)
})

it('saves two fuel receipts from one day side by side', async () => {
  const day = { start: '2026-04-05T00:00:00.000Z', end: '2026-04-05T00:00:00.000Z' }
  const litres = (value: string) => ({
    fieldName: 'fuel_volume_litres',
    value,
    unit: 'litres',
    domain: 'ENERGY',
    ...day,
  })
  const a = await confirm(
    'FUEL_RECEIPT',
    { receipt_or_invoice_number: '004418', supplier_name: 'Gulf Hilltop' },
    litres('61.42'),
  )
  const b = await confirm(
    'FUEL_RECEIPT',
    { receipt_or_invoice_number: '004419', supplier_name: 'Gulf Hilltop' },
    litres('40'),
  )
  expect([a.asked, b.asked]).toEqual([false, false])
  expect(
    await prisma.dataRecord.count({ where: { entityId, isActive: true, fieldName: 'fuel_volume_litres' } }),
  ).toBe(2)
})

it('asks about the same bill read again, and "replace" supersedes its figure and its event', async () => {
  const context = { meter_reference: 'MPAN 1200000000001', invoice_number: 'SVE-778120' }
  const asked = await confirm('ELECTRICITY_BILL', context, kwh('48260'))
  expect(asked.asked).toBe(true)

  const corrected = await confirm('ELECTRICITY_BILL', context, kwh('48260'), 'replace')
  expect(corrected.asked).toBe(false)
  const active = await prisma.dataRecord.findMany({
    where: { entityId, isActive: true, fieldName: 'total_consumption_kwh' },
  })
  // Site 1's figure was corrected; site 2's is untouched.
  expect(active.map(r => r.originalValue).sort()).toEqual([17905, 48260])
  const events = await prisma.event.findMany({
    where: { entityId, identity: { startsWith: 'meter:MPAN1200000000001' } },
  })
  expect(events.filter(e => e.isActive)).toHaveLength(1)
  expect(events.find(e => !e.isActive)?.supersededById).toBe(events.find(e => e.isActive)?.id)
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
