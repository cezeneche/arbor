// Refocus 4G.2: the API gives what the export gives, by API key. A key reads
// its own organisation only; a read-only key cannot write.
import { NextRequest } from 'next/server'

const auth = { value: { authorized: true, entityId: 'e1', scope: 'READ' } as Record<string, unknown> }
jest.mock('@/lib/api-key-auth', () => ({ authenticateApiKeyRequest: async () => auth.value }))
jest.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => ({ allowed: true }), RATE_LIMITS: {} }))
const wheres: unknown[] = []
jest.mock('@/lib/prisma', () => ({
  prisma: {
    dataRecord: {
      findMany: async (a: { where: unknown }) => {
        wheres.push(a.where)
        return [
          {
            id: 'r1',
            domain: 'ENERGY',
            fieldName: 'total_consumption_kwh',
            value: 173700,
            unit: 'mj',
            trustTier: 'A',
            confidenceScore: 1,
            periodStart: new Date('2026-03-01T00:00:00Z'),
            periodEnd: new Date('2026-03-31T00:00:00Z'),
            extractionMethod: 'DOCUMENT_AI',
            submittedAt: new Date('2026-04-01T00:00:00Z'),
            sourceText: 'Total 48,250 kWh',
            auditHash: 'h',
            originalValue: 48250,
            originalUnit: 'kWh',
            documentId: 'd1',
            eventId: 'ev1',
          },
        ]
      },
    },
  },
}))
const typedGiven: unknown[] = []
jest.mock('@/lib/layer3/typed-out', () => ({
  typedRecordsGoingOut: async (_db: unknown, figures: unknown[]) => {
    typedGiven.push(figures)
    return {
      facts: [
        {
          id: 'f1',
          entityId: 'e1',
          documentId: 'd1',
          name: 'supplier_name',
          value: 'Severn',
          trustTier: 'A',
        },
      ],
      events: [{ id: 'ev1' }],
    }
  },
}))
const scopesAsked: unknown[] = []
jest.mock('@/lib/layer3/record-scope', () => ({
  recordScopes: async (_db: unknown, entityId: string, params: unknown) => {
    scopesAsked.push([entityId, params])
    return []
  },
}))

import { GET, POST } from '../route'

beforeEach(() => {
  auth.value = { authorized: true, entityId: 'e1', scope: 'READ' }
  wheres.length = 0
  typedGiven.length = 0
  scopesAsked.length = 0
})

describe('a read-only key', () => {
  it('reads its own figures with trust labels in words, and the facts and events that go with them', async () => {
    const res = await GET(new NextRequest('http://arbor.test/api/v1/records?domain=ENERGY&supplier=p1'))
    const body = await res.json()
    expect(body.records[0]).toMatchObject({
      id: 'r1',
      trustTier: 'A',
      trustLabel: 'Verified',
      sourceText: 'Total 48,250 kWh',
    })
    expect(body.facts).toEqual([expect.objectContaining({ id: 'f1', trustLabel: 'Verified' })])
    expect(body.events).toEqual([{ id: 'ev1' }])
    expect(wheres[0]).toMatchObject({ entityId: 'e1', isActive: true })
    expect(typedGiven[0]).toEqual([{ entityId: 'e1', documentId: 'd1', eventId: 'ev1' }])
    // The same narrowings as the export: supplier, product, site, reference.
    expect(scopesAsked[0]).toEqual(['e1', { supplier: 'p1', product: null, site: null, reference: null }])
  })

  it('downloads the facts as a spreadsheet, like the export', async () => {
    const res = await GET(new NextRequest('http://arbor.test/api/v1/records?what=facts'))
    expect(res.headers.get('content-type')).toMatch(/text\/csv/)
    expect((await res.text()).split('\n')[1]).toMatch(/^f1,d1,supplier_name,Severn/)
  })

  it('cannot write', async () => {
    const res = await POST(
      new NextRequest('http://arbor.test/api/v1/records', { method: 'POST', body: '[]' }),
    )
    expect(res.status).toBe(403)
  })
})

it('no key, or a revoked one, reads nothing', async () => {
  auth.value = { authorized: false, reason: 'Invalid API key' }
  expect((await GET(new NextRequest('http://arbor.test/api/v1/records'))).status).toBe(401)
  expect(wheres).toHaveLength(0)
})
