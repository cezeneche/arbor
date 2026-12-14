// Refocus 4G.1: a buyer's export carries a supplier's typed facts only where it
// carries the figures they describe. A grant to energy figures never shows a
// materials line's description, nor anything of a supplier with no grant; and
// each exported figure is written to the access log.
import { NextRequest } from 'next/server'

jest.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => ({ session: { user: { id: 'buyer-user', entityId: 'buyer' } }, response: null }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/layer3/load-definitions', () => ({ withDefinitions: async (r: unknown[]) => r }))
const logged: unknown[] = []
jest.mock('@/lib/layer3/grant-access', () => ({
  logRecordAccess: async (...a: unknown[]) => {
    logged.push(a)
  },
}))

const rec = (id: string, entityId: string, domain: string, documentId: string, eventId: string | null) => ({
  id,
  entityId,
  domain,
  fieldName: domain === 'ENERGY' ? 'total_consumption_kwh' : 'quantity',
  value: 1,
  unit: domain === 'ENERGY' ? 'mj' : 'kg',
  trustTier: 'A',
  confidenceScore: 1,
  periodStart: new Date('2026-03-01T00:00:00Z'),
  periodEnd: new Date('2026-03-31T00:00:00Z'),
  extractionMethod: 'DOCUMENT_AI',
  documentId,
  eventId,
  submittedAt: new Date('2026-04-01T00:00:00Z'),
  sourceText: 's',
  auditHash: 'h',
  originalValue: 1,
  originalUnit: 'kWh',
})
const RECORDS = [
  rec('bill-kwh', 'supplier-1', 'ENERGY', 'bill', 'bill-event'),
  rec('invoice-line', 'supplier-1', 'MATERIALS', 'invoice', 'line-event'),
  rec('other-supplier', 'supplier-2', 'ENERGY', 'bill-2', null),
]
const fact = (
  id: string,
  entityId: string,
  documentId: string,
  eventId: string | null,
  lineIndex: number | null,
) => ({
  id,
  entityId,
  documentId,
  eventId,
  name: lineIndex === null ? 'supplier_name' : 'line_description',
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
const FACTS = [
  fact('bill-supplier', 'supplier-1', 'bill', 'bill-event', null),
  fact('invoice-line-description', 'supplier-1', 'invoice', 'line-event', 0),
  fact('invoice-supplier', 'supplier-1', 'invoice', 'invoice-event', null),
  fact('other-supplier-fact', 'supplier-2', 'bill-2', null, null),
]
const grants = { value: [] as Record<string, unknown>[] }
jest.mock('@/lib/prisma', () => ({
  prisma: {
    dataAccessGrant: { findMany: async () => grants.value },
    dataRecord: {
      findMany: async (a: { where: { entityId: { in: string[] } } }) =>
        RECORDS.filter(r => a.where.entityId.in.includes(r.entityId)),
    },
    fact: {
      findMany: async (a: { where: { entityId: { in: string[] }; documentId: { in: string[] } } }) =>
        FACTS.filter(
          f => a.where.entityId.in.includes(f.entityId) && a.where.documentId.in.includes(f.documentId),
        ),
    },
    event: { findMany: async () => [] },
  },
}))

import { GET } from '../route'

const energyGrant = {
  grantorEntityId: 'supplier-1',
  domain: 'ENERGY',
  periodStart: null,
  periodEnd: null,
  fieldNames: null,
}

beforeEach(() => {
  logged.length = 0
  grants.value = [energyGrant]
})

it('an energy grant shows the bill’s facts, and nothing of the materials invoice or another supplier', async () => {
  const res = await GET(new NextRequest('http://arbor.test/api/query/export?what=facts'))
  const csv = await res.text()
  expect(csv).toContain('bill-supplier')
  expect(csv).not.toContain('invoice-line-description')
  expect(csv).not.toContain('invoice-supplier')
  expect(csv).not.toContain('other-supplier-fact')
})

it('a grant to everything of the supplier shows the invoice line’s facts with its figures', async () => {
  grants.value = [{ ...energyGrant, domain: null }]
  const csv = await (await GET(new NextRequest('http://arbor.test/api/query/export?what=facts'))).text()
  expect(csv).toContain('invoice-line-description')
  expect(csv).toContain('invoice-supplier')
  expect(csv).not.toContain('other-supplier-fact')
})

it('the exported figures are written to the access log, and only those', async () => {
  await GET(new NextRequest('http://arbor.test/api/query/export'))
  expect(logged).toEqual([[['bill-kwh'], 'buyer', 'EXPORT']])
})

it('a grant that names its fields shows only facts of those names', async () => {
  grants.value = [{ ...energyGrant, fieldNames: ['total_consumption_kwh'] }]
  const csv = await (await GET(new NextRequest('http://arbor.test/api/query/export?what=facts'))).text()
  expect(csv).not.toContain('bill-supplier')
  grants.value = [{ ...energyGrant, fieldNames: ['total_consumption_kwh', 'supplier_name'] }]
  const named = await (await GET(new NextRequest('http://arbor.test/api/query/export?what=facts'))).text()
  expect(named).toContain('bill-supplier')
})
