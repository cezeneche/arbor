// Refocus 4G.2: a buyer's key reads a supplier's figures and typed facts only as
// far as its grants reach, and each figure read is logged.
import { NextRequest } from 'next/server'

jest.mock('@/lib/api-key-auth', () => ({
  authenticateApiKeyRequest: async () => ({ authorized: true, entityId: 'buyer', scope: 'READ' }),
}))
jest.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => ({ allowed: true }), RATE_LIMITS: {} }))
const logged: unknown[] = []
jest.mock('@/lib/layer3/grant-access', () => ({
  logRecordAccess: async (...a: unknown[]) => {
    logged.push(a)
  },
}))
const grants = { value: [] as Record<string, unknown>[] }
const rec = (id: string, domain: string, documentId: string, eventId: string | null) => ({
  id,
  entityId: 'supplier-1',
  domain,
  fieldName: domain === 'ENERGY' ? 'total_consumption_kwh' : 'quantity',
  value: 1,
  unit: 'mj',
  originalValue: 1,
  originalUnit: 'kWh',
  periodStart: new Date('2026-03-01T00:00:00Z'),
  periodEnd: new Date('2026-03-31T00:00:00Z'),
  trustTier: 'A',
  confidenceScore: 1,
  sourceText: 's',
  extractionMethod: 'DOCUMENT_AI',
  documentId,
  eventId,
  auditHash: 'h',
})
const fact = (
  id: string,
  documentId: string,
  eventId: string | null,
  lineIndex: number | null,
  name: string,
) => ({
  id,
  entityId: 'supplier-1',
  documentId,
  eventId,
  name,
  valueType: 'TEXT',
  valueText: id,
  valueDate: null,
  valueAmount: null,
  currency: null,
  valueBoolean: null,
  trustTier: 'A',
  sourceText: id,
  auditHash: 'h',
  event: eventId ? { lineIndex } : null,
})
jest.mock('@/lib/prisma', () => ({
  prisma: {
    dataAccessGrant: { findMany: async () => grants.value },
    dataRecord: {
      findMany: async () => [
        rec('bill', 'ENERGY', 'bill-doc', 'bill-ev'),
        rec('line', 'MATERIALS', 'inv-doc', 'line-ev'),
      ],
    },
    fact: {
      findMany: async (a: { where: { documentId: { in: string[] } } }) =>
        [
          fact('bill-supplier', 'bill-doc', 'bill-ev', null, 'supplier_name'),
          fact('line-description', 'inv-doc', 'line-ev', 0, 'line_description'),
        ].filter(f => a.where.documentId.in.includes(f.documentId)),
    },
    event: { findMany: async () => [] },
  },
}))

import { GET } from '../route'

const get = () =>
  GET(new NextRequest('http://arbor.test/api/v1/supply-chain/supplier-1/records'), {
    params: Promise.resolve({ supplierId: 'supplier-1' }),
  })
const energy = { domain: 'ENERGY', periodStart: null, periodEnd: null, fieldNames: null }

beforeEach(() => {
  logged.length = 0
  grants.value = [energy]
})

it('with no grant, nothing', async () => {
  grants.value = []
  expect((await get()).status).toBe(403)
})

it('an energy grant gives the bill and its facts, not the materials line, and logs what it gave', async () => {
  const body = await (await get()).json()
  expect(body.records.map((r: { id: string; trustLabel: string }) => [r.id, r.trustLabel])).toEqual([
    ['bill', 'Verified'],
  ])
  expect(body.facts.map((f: { id: string }) => f.id)).toEqual(['bill-supplier'])
  expect(logged).toEqual([[['bill'], 'buyer', 'API']])
})

it('a grant naming its fields gives facts of those names only', async () => {
  grants.value = [{ ...energy, fieldNames: ['total_consumption_kwh'] }]
  expect((await (await get()).json()).facts).toEqual([])
})
