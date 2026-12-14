// Refocus 4G.1, against a real Postgres (migration 20261218000000_share_fact_ids):
// a share issued before facts were frozen gets none, and shows none; a share
// shows the facts it was issued with, never one added to the document later.
import { prisma } from '@/lib/prisma'
import { shareFactWhere } from '../share-records'

const run = `${Date.now()}`
const entityId = `ent_sf_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Share Ltd', country: 'GB', sector: 'manufacturing' },
  })
})
afterAll(async () => {
  await prisma.$disconnect()
})

test('an old share has no facts frozen, so it shows none', async () => {
  // As every share issued before the column existed: no factIds given.
  const old = await prisma.sharedExport.create({
    data: { entityId, tokenHash: `old_${run}`, packageHash: 'h', recordIds: ['r1'], createdById: 'u1' },
  })
  expect(old.factIds).toEqual([])
  expect(shareFactWhere(old)).toBeNull()
})

test('a new share shows exactly the facts it froze', async () => {
  const share = await prisma.sharedExport.create({
    data: {
      entityId,
      tokenHash: `new_${run}`,
      packageHash: 'h',
      recordIds: ['r1'],
      factIds: ['f1'],
      createdById: 'u1',
    },
  })
  expect(shareFactWhere(share)).toEqual({ entityId, id: { in: ['f1'] } })
})
