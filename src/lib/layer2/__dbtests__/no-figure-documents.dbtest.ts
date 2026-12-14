// Refocus 4C.5 and 4C.6, against a real Postgres, through the confirm write.
//
// Done when: each document with no figure saves with its compulsory fields,
// and the duplicate-certificate rule still works.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { documentIdentity } from '../confirm/identity'
import { factsFromConfirmed } from '../confirm/facts'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_nf_${run}`
const userId = `usr_nf_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'No Figure Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@nf.test`, name: 'NF' } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

let n = 0
async function save(documentType: string, values: Record<string, string>, onDuplicate?: 'replace') {
  n += 1
  const documentId = `doc_nf_${run}_${n}`
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: `${documentId}.pdf`,
      fileType: 'application/pdf',
      documentType: documentType as never,
      blobUrl: `test://${documentId}`,
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const confirmed = new Map(Object.entries(values))
  const extracted = new Map(
    Object.entries(values).map(([k, v]) => [
      k,
      { rawValue: v, sourceText: `${k}: ${v}`, confidenceScore: 0.95 },
    ]),
  )
  const { facts } = factsFromConfirmed({ confirmed, extracted, documentTier: 'A' })
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType,
      cbamDocument: false,
      prepared: [],
      trustTier: 'A',
      onDuplicate,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      identity: documentIdentity(documentType, confirmed, { start: new Date(), end: new Date() }),
      facts,
      period: null,
    }),
  )
  return documentId
}

it.each([
  [
    'DELIVERY_NOTE',
    {
      shipper_name: 'Borusan Mannesmann',
      consignee_name: 'No Figure Ltd',
      delivery_date: '14/04/2026',
      delivery_note_reference: 'DN-1101',
      line_items: '[{"product":"pipe"}]',
    },
  ],
  [
    'PURCHASE_ORDER',
    {
      buyer_name: 'No Figure Ltd',
      supplier_name: 'Borusan Mannesmann',
      po_number: 'PO-77',
      po_date: '01/04/2026',
      line_items: '[{"product":"pipe"}]',
      currency: 'EUR',
    },
  ],
  [
    'BILL_OF_MATERIALS',
    {
      entity_name: 'No Figure Ltd',
      product_type: 'Pipe 60mm',
      product_specification: 'EN 10219',
      bom_version: 'v3',
      effective_date: '01/01/2026',
      line_items: '[]',
    },
  ],
  [
    'PRODUCT_CERTIFICATE',
    {
      certificate_holder_name: 'No Figure Ltd',
      certificate_type: 'CE',
      issuing_body: 'BSI',
      certificate_number: 'CE-1',
      scope_of_certification: 'Pipes',
      issue_date: '01/01/2026',
      expiry_date: '31/12/2028',
    },
  ],
  [
    'ENVIRONMENTAL_CERTIFICATE',
    {
      certificate_holder_name: 'No Figure Ltd',
      standard: 'ISO 14001',
      issuing_body: 'BSI',
      accreditation_body: 'UKAS',
      certificate_number: 'EMS-9',
      scope: 'Site',
      issue_date: '01/01/2026',
      expiry_date: '31/12/2028',
    },
  ],
  ['CHAIN_OF_CUSTODY', { document_reference: 'COC-1', product_type: 'Timber' }],
])('saves a %s with every compulsory value as a fact', async (type, values) => {
  const documentId = await save(type, values)
  const facts = await prisma.fact.findMany({ where: { documentId, isActive: true } })
  // Lines are stored as their own events (4E.1), not as one block of text.
  expect(facts.map(f => f.name).sort()).toEqual(
    Object.keys(values)
      .filter(k => k !== 'line_items')
      .sort(),
  )
  expect(facts.every(f => f.trustTier === 'A' && f.sourceText)).toBe(true)
  expect(await prisma.event.count({ where: { documentId, isActive: true } })).toBe(1)
})

it('replaces a certificate saved again: its event and every fact, nothing deleted', async () => {
  const values = {
    certificate_holder_name: 'No Figure Ltd',
    certificate_type: 'CE',
    issuing_body: 'BSI',
    certificate_number: 'CE-1',
    scope_of_certification: 'Pipes and fittings',
    issue_date: '01/01/2026',
    expiry_date: '31/12/2028',
  }
  const second = await save('PRODUCT_CERTIFICATE', values, 'replace')
  const all = await prisma.fact.findMany({ where: { entityId, name: 'scope_of_certification' } })
  expect(all.filter(f => f.isActive).map(f => [f.documentId, f.valueText])).toEqual([
    [second, 'Pipes and fittings'],
  ])
  expect(all.find(f => !f.isActive)?.supersededById).toBe(all.find(f => f.isActive)?.id)
  expect(await prisma.event.count({ where: { entityId, identity: 'certificate:CE1', isActive: true } })).toBe(
    1,
  )
})

it('stores dates as dates and references as identifiers', async () => {
  const expiry = await prisma.fact.findFirstOrThrow({
    where: { entityId, name: 'expiry_date', isActive: true },
  })
  expect(expiry.valueType).toBe('DATE')
  expect(expiry.valueDate?.toISOString()).toBe('2028-12-31T00:00:00.000Z')
  const po = await prisma.fact.findFirstOrThrow({ where: { entityId, name: 'po_number' } })
  expect(po.valueType).toBe('IDENTIFIER')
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
