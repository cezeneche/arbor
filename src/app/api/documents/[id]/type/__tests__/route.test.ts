// Refocus 4E.7: change a document's kind before saving, and read it again.
// Done when: an emailed "Other" document can become a bill and be saved.
import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const state = { document: null as Row | null, claim: 1 }
const calls = { updates: [] as Row[], sent: [] as Row[] }

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/inngest/client', () => ({ inngest: { send: async (e: Row) => calls.sent.push(e) } }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: {
      findUnique: async () => state.document,
      updateMany: async (a: Row) => {
        calls.updates.push(a)
        return { count: state.claim }
      },
    },
  },
}))

import { POST } from '../route'

const doc = (o: Row = {}): Row => ({
  id: 'doc-1',
  entityId: 'entity-1',
  status: 'REVIEW_REQUIRED',
  documentType: 'OTHER',
  entity: { legalName: 'Acme Ltd' },
  ...o,
})
async function change(documentType: unknown) {
  const res = await POST(
    new NextRequest('http://arbor.test/x', { method: 'POST', body: JSON.stringify({ documentType }) }),
    { params: Promise.resolve({ id: 'doc-1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = doc()
  state.claim = 1
  calls.updates = []
  calls.sent = []
})

it('turns an emailed "Other" document into a bill and reads it again as one', async () => {
  const { status } = await change('ELECTRICITY_BILL')
  expect(status).toBe(202)
  expect(calls.updates[0]).toMatchObject({ data: { documentType: 'ELECTRICITY_BILL', status: 'PENDING' } })
  expect(calls.sent[0]).toMatchObject({
    name: 'document/uploaded',
    data: { documentId: 'doc-1', documentType: 'ELECTRICITY_BILL' },
  })
})

it('refuses after saving, saying to remove it and upload it again as the new kind', async () => {
  state.document = doc({ status: 'ACCEPTED' })
  const { status, body } = await change('ELECTRICITY_BILL')
  expect(status).toBe(409)
  expect(body.error).toBe(
    'This document is already saved. Remove it, then upload it again as an electricity bill.',
  )
  expect(calls.sent).toEqual([])
})

it('refuses a kind that does not exist, another organisation’s document, and a change racing another', async () => {
  expect((await change('SHOE_BOX')).status).toBe(400)
  state.document = doc({ entityId: 'entity-2' })
  expect((await change('GAS_BILL')).status).toBe(403)
  state.document = doc()
  state.claim = 0
  expect((await change('GAS_BILL')).body.code).toBe('CONFLICT')
  expect(calls.sent).toEqual([])
})
