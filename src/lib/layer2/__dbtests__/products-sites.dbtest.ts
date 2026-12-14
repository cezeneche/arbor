// Refocus 4E.4, against a real Postgres, through the confirm write.
// Done when: two meters give two sites, and a person can join one product with
// two names.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { joinProducts } from '@/lib/parties/write'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_ps_${run}`
const userId = `usr_ps_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Sites Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@ps.test`, name: 'PS' } })
})
afterAll(async () => {
  await prisma.$disconnect()
})

let n = 0
async function save(extra: { site?: { meterRef: string; name: string | null }; products?: string[] }) {
  n += 1
  const documentId = `doc_ps_${run}_${n}`
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: `d-${n}.pdf`,
      fileType: 'application/pdf',
      documentType: 'ELECTRICITY_BILL',
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType: 'ELECTRICITY_BILL',
      cbamDocument: false,
      prepared: [],
      trustTier: 'B',
      onDuplicate: undefined,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      facts: [],
      period: null,
      ...extra,
    }),
  )
}

it('gives two meters two sites, and the same meter again its own site', async () => {
  await save({ site: { meterRef: 'MPAN 12 0000 0000 001', name: 'North Works' } })
  await save({ site: { meterRef: 'MPAN 12 0000 0000 002', name: 'South Works' } })
  await save({ site: { meterRef: 'mpan 1200000000001', name: 'North Works, Dudley' } })
  const sites = await prisma.site.findMany({ where: { ownerEntityId: entityId }, orderBy: { name: 'asc' } })
  expect(sites.map(s => [s.name, s.meterRefs])).toEqual([
    ['North Works', ['MPAN1200000000001']],
    ['South Works', ['MPAN1200000000002']],
  ])
})

it('keeps two names as two products until a person joins them, then finds one by either name', async () => {
  await save({ products: ['Welded tube 48.3 x 3.2', 'Tube 48.3x3.2'] })
  const [a, b] = await prisma.product.findMany({
    where: { ownerEntityId: entityId },
    orderBy: { createdAt: 'asc' },
  })
  expect([a.name, b.name]).toEqual(['Welded tube 48.3 x 3.2', 'Tube 48.3x3.2'])
  await runSerializable(tx =>
    joinProducts(tx, { ownerEntityId: entityId, keepId: a.id, mergeId: b.id, userId }),
  )
  expect(await prisma.product.count({ where: { ownerEntityId: entityId, isActive: true } })).toBe(1)
  await save({ products: ['TUBE 48.3X3.2'] })
  expect(await prisma.product.count({ where: { ownerEntityId: entityId } })).toBe(2)
})

it('leaves a chain that verifies, every entry matching its row', async () => {
  const [entries, records, events, facts, products, sites, aliases] = await Promise.all([
    prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } }),
    prisma.dataRecord.findMany({ where: { entityId } }),
    prisma.event.findMany({ where: { entityId } }),
    prisma.fact.findMany({ where: { entityId } }),
    prisma.product.findMany({ where: { ownerEntityId: entityId } }),
    prisma.site.findMany({ where: { ownerEntityId: entityId } }),
    prisma.alias.findMany({ where: { ownerEntityId: entityId } }),
  ])
  const chain = entries.map(e => ({ ...e, payload: e.payload as unknown as ChainPayload }))
  expect(verifyChain(chain)).toBe(true)
  const rows = {
    records: new Map(records.map(r => [r.id, r])),
    events: new Map(events.map(r => [r.id, r])),
    facts: new Map(facts.map(r => [r.id, r])),
    products: new Map(products.map(r => [r.id, r])),
    sites: new Map(sites.map(r => [r.id, r])),
    aliases: new Map(aliases.map(r => [r.id, r])),
  }
  expect(chain.flatMap(e => chainEntryProblems(e.eventType, e.payload, rows))).toEqual([])
})
