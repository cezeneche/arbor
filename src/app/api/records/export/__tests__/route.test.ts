import { NextRequest } from 'next/server'

// Refocus 4A.2: an organisation downloads its own records — CSV or JSON, with
// the screen's filters, trust labels in plain words, and nothing cut off.
const session = { user: { id: 'u1', entityId: 'e1' } }
jest.mock('@/lib/auth-helpers', () => ({ requireAuth: async () => ({ session, response: null }) }))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))

const TOTAL = 10_000
const wheres: unknown[] = []
const rec = (i: number) => ({
  id: `r${String(i).padStart(5, '0')}`,
  domain: 'ENERGY',
  fieldName: 'total_consumption_kwh',
  value: i,
  unit: 'MJ',
  trustTier: i % 2 ? 'A' : 'B',
  confidenceScore: 0.95,
  periodStart: new Date('2026-01-01'),
  periodEnd: new Date('2026-01-31'),
  extractionMethod: 'DOCUMENT_AI',
  documentId: 'd1',
  submittedAt: new Date('2026-02-01'),
  sourceText: 'x',
  auditHash: 'h',
  originalValue: i,
  originalUnit: 'kWh',
})
const typed = { facts: [] as unknown[], events: [] as unknown[], given: [] as unknown[] }
jest.mock('@/lib/layer3/typed-out', () => ({
  typedRecordsGoingOut: async (_db: unknown, figures: unknown[]) => {
    typed.given = figures
    return { facts: typed.facts, events: typed.events }
  },
}))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    dataRecord: {
      findMany: async (args: { where: unknown; take: number; cursor?: { id: string }; skip?: number }) => {
        wheres.push(args.where)
        const start = args.cursor ? Number(args.cursor.id.slice(1)) + (args.skip ?? 0) : 0
        return Array.from({ length: Math.max(0, Math.min(args.take, TOTAL - start)) }, (_, k) =>
          rec(start + k),
        )
      },
    },
  },
}))

import { GET } from '../route'

const get = (qs: string) => GET(new NextRequest(`https://arbor.test/api/records/export?${qs}`))

beforeEach(() => (wheres.length = 0))

it('exports every one of 10,000 records as CSV, with plain trust labels', async () => {
  const res = await get('format=csv')
  expect(res.headers.get('content-type')).toMatch(/text\/csv/)
  expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="arbor-records-.*\.csv"/)
  const lines = (await res.text()).split('\r\n')
  expect(lines).toHaveLength(TOTAL + 1)
  expect(lines[0]).toMatch(/,trustLabel$/)
  expect(lines[1]).toMatch(/,Declared$/)
  expect(lines[2]).toMatch(/,Verified$/)
})

it('exports JSON in full too', async () => {
  const body = await (await get('format=json')).json()
  expect(body.records).toHaveLength(TOTAL)
  expect(body.records[1].trustLabel).toBe('Verified')
})

it('exports only the signed-in organisation, whatever the request names', async () => {
  await get('format=csv&entityId=someone-else&entity=someone-else')
  expect(wheres.length).toBeGreaterThan(0)
  for (const where of wheres) expect(where).toMatchObject({ entityId: 'e1', isActive: true })
})

it('applies the same filters as the Records screen', async () => {
  await get('format=csv&domain=ENERGY&tier=A&from=2026-01-01&to=2026-03-31')
  expect(wheres[0]).toMatchObject({ entityId: 'e1', domain: 'ENERGY', trustTier: 'A' })
})

it('refuses a format it does not offer', async () => {
  expect((await get('format=xlsx')).status).toBe(400)
})

// refocus 4G.1: typed facts leave with the records they describe.
describe('typed facts', () => {
  const fact = {
    id: 'f1',
    entityId: 'e1',
    documentId: 'd1',
    eventId: null,
    name: 'supplier_name',
    valueType: 'TEXT',
    value: 'Severn Valley Energy',
    currency: null,
    trustTier: 'A',
    sourceText: 'Severn Valley Energy',
    auditHash: 'h',
  }
  beforeEach(() => {
    typed.facts = [fact]
    typed.events = []
  })

  it('JSON carries the facts and events that go with the records, worked out from the same records', async () => {
    const res = await GET(new NextRequest('http://arbor.test/api/records/export?format=json&domain=ENERGY'))
    const body = await res.json()
    expect(body.facts).toEqual([{ ...fact, trustLabel: 'Verified' }])
    expect(body.events).toEqual([])
    expect((typed.given as { entityId: string }[]).every(f => f.entityId === 'e1')).toBe(true)
    expect(typed.given).toHaveLength(TOTAL)
  })

  it('what=facts downloads the facts as a spreadsheet', async () => {
    const res = await GET(new NextRequest('http://arbor.test/api/records/export?what=facts'))
    expect(res.headers.get('content-disposition')).toMatch(/arbor-facts-.*\.csv/)
    const text = await res.text()
    expect(text.split('\n')[1]).toMatch(/^f1,d1,supplier_name,Severn Valley Energy/)
  })
})
