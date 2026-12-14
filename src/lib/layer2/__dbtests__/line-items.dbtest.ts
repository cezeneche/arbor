// Refocus 4E.1, against a real Postgres, through the confirm write: every line
// stored with its source, and the same document read again replaces its lines.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { documentIdentity } from '../confirm/identity'
import { parseLineItems, planLineItems } from '../confirm/lines'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_li_${run}`
const userId = `usr_li_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Lines Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@li.test`, name: 'LI' } })
})
afterAll(async () => {
  await prisma.$disconnect()
})

const LINES = [
  { description: 'Welded tube 48.3 x 3.2 S235', quantity: '12', unit: 'bundles' },
  { description: 'Welded tube 60.3 x 3.6 S235', quantity: '6.75', unit: 'MT' },
  { description: 'End caps 48mm', quantity: '4,000', unit: 'pcs' },
  { description: 'Packing timber (returnable)', quantity: '310', unit: 'lbs' },
]
const SOURCE = [
  'Pos | Goods | Quantity | UoM',
  ...LINES.map((l, i) => `${i + 1} | ${l.description} | ${l.quantity} | ${l.unit}`),
].join('\n')
const day = { start: new Date('2026-03-18T00:00:00Z'), end: new Date('2026-03-18T00:00:00Z') }

let n = 0
async function save(lines: typeof LINES, onDuplicate?: 'replace') {
  n += 1
  const documentId = `doc_li_${run}_${n}`
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: `dn-${n}.pdf`,
      fileType: 'application/pdf',
      documentType: 'DELIVERY_NOTE',
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const values = new Map([
    ['delivery_note_reference', 'DN-88402'],
    ['shipper_name', 'Borusan'],
  ])
  const identity = documentIdentity('DELIVERY_NOTE', values, day)
  const planned = planLineItems({
    documentType: 'DELIVERY_NOTE',
    documentId,
    identity: identity?.identity ?? null,
    lines: parseLineItems(JSON.stringify(lines)),
    readLines: parseLineItems(JSON.stringify(LINES)),
    source: SOURCE,
    period: day,
    documentTier: 'A',
  })
  expect(planned.problems).toEqual([])
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType: 'DELIVERY_NOTE',
      cbamDocument: false,
      prepared: [],
      trustTier: 'A',
      onDuplicate,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      identity,
      facts: [],
      period: day,
      lines: planned.groups,
    }),
  )
  return documentId
}

it('stores every line of a delivery note with its quantity and its own row as its source (case 03)', async () => {
  const documentId = await save(LINES)
  const records = await prisma.dataRecord.findMany({
    where: { documentId, isActive: true },
    include: { event: true },
    orderBy: { originalValue: 'asc' },
  })
  expect(records.map(r => [r.originalValue, r.originalUnit])).toEqual([
    [6.75, 'MT'],
    [12, 'bundles'],
    [310, 'lbs'],
    [4000, 'pcs'],
  ])
  expect(records.every(r => r.trustTier === 'A' && r.sourceText && r.event?.kind === 'DELIVERY_LINE')).toBe(
    true,
  )
  expect(await prisma.event.count({ where: { documentId, isActive: true, lineIndex: { not: null } } })).toBe(
    4,
  )
})

it('the same note read again, corrected, replaces its lines one for one', async () => {
  const corrected = LINES.map((l, i) => (i === 1 ? { ...l, quantity: '6.8' } : l))
  const second = await save(corrected, 'replace')
  const active = await prisma.dataRecord.findMany({ where: { entityId, isActive: true } })
  expect(active).toHaveLength(4)
  expect(active.every(r => r.documentId === second)).toBe(true)
  expect(active.find(r => r.originalUnit === 'MT')).toMatchObject({ originalValue: 6.8, trustTier: 'B' })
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
