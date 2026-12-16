// Refocus 4H.3: an SME finds a figure, a supplier and a line item from one
// search box, each a link to the records it covers. Own organisation only.
import { searchData } from '../data-search'

const calls: { model: string; where: Record<string, unknown> }[] = []
const db = {
  party: {
    findMany: async (a: { where: Record<string, unknown> }) => {
      calls.push({ model: 'party', where: a.where })
      return [{ id: 'p1', name: 'Borusan Mannesmann Boru' }]
    },
  },
  product: {
    findMany: async (a: { where: Record<string, unknown> }) => {
      calls.push({ model: 'product', where: a.where })
      return [{ id: 'pr1', name: 'Welded tube 60.3 x 3.6' }]
    },
  },
  fact: {
    findMany: async (a: { where: Record<string, unknown> }) => {
      calls.push({ model: 'fact', where: a.where })
      return [
        { name: 'line_description', valueText: 'Welded tube 60.3 x 3.6', eventId: 'ev1', documentId: 'd1' },
        { name: 'invoice_number', valueText: 'BMB-26-0917', eventId: 'ev0', documentId: 'd1' },
      ]
    },
  },
  dataRecord: {
    findMany: async (a: { where: Record<string, unknown> }) => {
      calls.push({ model: 'dataRecord', where: a.where })
      return [
        {
          id: 'r1',
          fieldName: 'total_consumption_kwh',
          originalValue: 48250,
          originalUnit: 'kWh',
          periodStart: new Date('2026-03-01T00:00:00Z'),
          periodEnd: new Date('2026-03-31T00:00:00Z'),
          eventId: 'ev1',
          trustTier: 'A',
        },
      ]
    },
  },
}

beforeEach(() => {
  calls.length = 0
})

it('finds a supplier, a product, a line item and a reference, each linking to its records', async () => {
  const out = await searchData(db as never, 'e1', 'tube')
  expect(out.suppliers).toEqual([{ label: 'Borusan Mannesmann Boru', href: '/records?supplier=p1' }])
  expect(out.products).toEqual([{ label: 'Welded tube 60.3 x 3.6', href: '/records?product=pr1' }])
  expect(out.lines).toEqual([{ label: 'Welded tube 60.3 x 3.6', href: '/records?record=r1' }])
  expect(out.references).toEqual([{ label: 'BMB-26-0917', href: '/records?reference=BMB-26-0917' }])
})

it('finds a figure by what it is', async () => {
  const out = await searchData(db as never, 'e1', 'electricity')
  expect(out.figures[0]).toEqual({
    label: 'Energy used: 48,250 kWh, 1 Mar 2026 to 31 Mar 2026 (Verified)',
    href: '/records?record=r1',
  })
})

it('looks only in the organisation’s own data', async () => {
  await searchData(db as never, 'e1', 'tube')
  for (const c of calls) {
    expect(c.where.entityId ?? c.where.ownerEntityId).toBe('e1')
  }
})

it('a blank search finds nothing and asks nothing', async () => {
  expect(await searchData(db as never, 'e1', '  ')).toEqual({
    suppliers: [],
    products: [],
    lines: [],
    references: [],
    figures: [],
  })
  expect(calls).toHaveLength(0)
})
