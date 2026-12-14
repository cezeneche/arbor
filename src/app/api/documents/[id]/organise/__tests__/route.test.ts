// Refocus 4C.7: "Finish organising this document". The write itself is proved
// against a real database (organise.dbtest.ts); these check the route's rules.

import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const state = { document: null as Row | null, elsewhere: 0 }
const calls = { organised: [] as Row[] }

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: { findUnique: async () => state.document },
    event: { count: async () => state.elsewhere },
    $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn({}),
  },
}))
jest.mock('@/lib/layer2/confirm/organise', () => ({
  ...jest.requireActual('@/lib/layer2/confirm/organise'),
  writeOrganisation: async (_tx: unknown, o: Row) => {
    calls.organised.push(o)
    return { eventId: 'evt-1' }
  },
}))

import { POST } from '../route'

const fields = [
  { fieldName: 'certificate_number', rawValue: 'REGO-1', sourceText: 'No. REGO-1', confidenceScore: 0.97 },
  { fieldName: 'expiry_date', rawValue: '31/12/2027', sourceText: 'to 31/12/2027', confidenceScore: 0.95 },
]
const doc = (o: Row = {}): Row => ({
  id: 'doc-1',
  entityId: 'entity-1',
  documentType: 'RENEWABLE_CERTIFICATE',
  status: 'ACCEPTED',
  extractionJobs: [{ extractedFields: fields }],
  dataRecords: [{ trustTier: 'A', periodStart: new Date('2026-01-01'), periodEnd: new Date('2026-12-31') }],
  ...o,
})
const context = [
  { fieldName: 'certificate_number', confirmedValue: 'REGO-1' },
  { fieldName: 'expiry_date', confirmedValue: '31/12/2027' },
]

async function organise(body: unknown) {
  const res = await POST(
    new NextRequest('http://arbor.test/api/documents/doc-1/organise', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: 'doc-1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = doc()
  state.elsewhere = 0
  calls.organised = []
})

it('organises a saved document: its values become facts, as trusted as its figures', async () => {
  const { status } = await organise({ context })
  expect(status).toBe(200)
  const o = calls.organised[0] as { facts: Row[]; identity: Row }
  expect(o.identity).toEqual({ kind: 'OTHER', identity: 'certificate:REGO1' })
  expect(o.facts.map(f => [f.name, f.trustTier])).toEqual([
    ['certificate_number', 'A'],
    ['expiry_date', 'A'],
  ])
})

it('makes the facts Declared when any of the document’s figures is', async () => {
  state.document = doc({
    dataRecords: [
      { trustTier: 'A', periodStart: new Date('2026-01-01'), periodEnd: new Date('2026-12-31') },
      { trustTier: 'B', periodStart: new Date('2026-01-01'), periodEnd: new Date('2026-12-31') },
    ],
  })
  await organise({ context })
  expect((calls.organised[0] as { facts: Row[] }).facts.every(f => f.trustTier === 'B')).toBe(true)
})

it('makes a certificate already saved from another document Declared', async () => {
  state.elsewhere = 1
  await organise({ context })
  expect((calls.organised[0] as { facts: Row[] }).facts.every(f => f.trustTier === 'B')).toBe(true)
})

it('refuses a document that is not saved, or is someone else’s', async () => {
  state.document = doc({ status: 'REVIEW_REQUIRED' })
  expect((await organise({ context })).body.code).toBe('NOT_SAVED')
  state.document = doc({ entityId: 'entity-2' })
  expect((await organise({ context })).status).toBe(403)
  expect(calls.organised).toEqual([])
})

it('refuses when there is nothing to organise', async () => {
  const { status, body } = await organise({
    context: [{ fieldName: 'total_consumption_kwh', confirmedValue: '1' }],
  })
  expect(status).toBe(400)
  expect(body.code).toBe('NOTHING_TO_ORGANISE')
})

it('never organises a spreadsheet’s values as Verified (refocus 4B.8)', async () => {
  state.document = doc({ fileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  await organise({ context })
  expect((calls.organised[0] as { facts: Row[] }).facts.every(f => f.trustTier === 'B')).toBe(true)
})

it('gives an old delivery note its lines too (refocus 4E.1)', async () => {
  const lines = [{ description: 'Tube 76.1x3.2', quantity: '3.9', unit: 'tonnes' }]
  state.document = doc({
    documentType: 'DELIVERY_NOTE',
    extractionJobs: [
      {
        extractedFields: [
          {
            fieldName: 'line_items',
            rawValue: JSON.stringify(lines),
            sourceText: 'Item | Qty | Unit\nTube 76.1x3.2 | 3.9 | tonnes',
            confidenceScore: 0.9,
          },
        ],
      },
    ],
    dataRecords: [],
  })
  await organise({
    context: [
      { fieldName: 'delivery_date', confirmedValue: '02 Apr 2026' },
      { fieldName: 'line_items', confirmedValue: JSON.stringify(lines) },
    ],
  })
  const o = calls.organised[0] as { lines: { records: Row[] }[] }
  expect(o.lines).toHaveLength(1)
  expect(o.lines[0].records[0]).toMatchObject({ fieldName: 'quantity', value: 3.9, unit: 'tonnes' })
})
