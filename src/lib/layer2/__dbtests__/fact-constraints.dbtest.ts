// The database's own checks on a fact's value (migrations
// 20261210000000_typed_records and 20261214000000_fact_money_needs_currency),
// against a real Postgres. The writer checks the same rules first; these prove
// a direct write cannot get round them.

import { prisma } from '@/lib/prisma'

const run = `${Date.now()}`
const entityId = `ent_fc_${run}`
const userId = `usr_fc_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Fact Checks Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@fc.test`, name: 'FC' } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

const base = {
  entityId,
  name: 'invoice_total',
  trustTier: 'B' as const,
  extractionMethod: 'MANUAL_ENTRY' as const,
  submittedById: userId,
  auditHash: 'x',
}

it.each([
  ['money with no currency', { valueType: 'MONEY' as const, valueAmount: '10' }],
  ['money with a malformed currency', { valueType: 'MONEY' as const, valueAmount: '10', currency: 'euro' }],
  ['money with no amount', { valueType: 'MONEY' as const, currency: 'EUR' }],
  ['text in the money column', { valueType: 'TEXT' as const, valueText: 'x', valueAmount: '1' }],
  ['a date with no date', { valueType: 'DATE' as const, valueText: '2026-01-01' }],
])('refuses %s', async (_, value) => {
  await expect(prisma.fact.create({ data: { ...base, ...value } })).rejects.toThrow(/Fact_value_matches_type/)
})

it('accepts money with its currency', async () => {
  const row = await prisma.fact.create({
    data: { ...base, valueType: 'MONEY', valueAmount: '10', currency: 'EUR' },
  })
  expect(row.currency).toBe('EUR')
})
