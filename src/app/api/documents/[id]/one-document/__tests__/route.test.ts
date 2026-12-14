// Refocus 4E.11: a person says a file Arbor thought held several documents is
// one. The answer is kept with who gave it, on the reading it answers.
import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const two = {
  count: 2,
  parts: [
    { from: 1, to: 1 },
    { from: 2, to: 2 },
  ],
}
const state = { document: null as Row | null }
const calls = { jobs: [] as Row[] }

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: { findUnique: async () => state.document },
    extractionJob: {
      update: async (a: Row) => {
        calls.jobs.push(a)
        return {}
      },
    },
  },
}))

import { POST } from '../route'

const doc = (o: Row = {}): Row => ({
  id: 'doc-1',
  entityId: 'entity-1',
  status: 'REVIEW_REQUIRED',
  extractionJobs: [{ id: 'job-1', rawOutput: { fields: [], severalDocuments: two } }],
  ...o,
})
const answer = async () => {
  const res = await POST(new NextRequest('http://arbor.test/x', { method: 'POST' }), {
    params: Promise.resolve({ id: 'doc-1' }),
  })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = doc()
  calls.jobs = []
})

it('keeps the answer, and who gave it, on the reading', async () => {
  expect((await answer()).status).toBe(200)
  expect(calls.jobs).toEqual([
    {
      where: { id: 'job-1' },
      data: {
        rawOutput: {
          fields: [],
          severalDocuments: { ...two, oneDocument: { by: 'user-1', at: expect.any(String) } },
        },
      },
    },
  ])
})

it('nothing to answer when the file was not thought to hold several', async () => {
  state.document = doc({ extractionJobs: [{ id: 'job-1', rawOutput: { fields: [] } }] })
  expect((await answer()).status).toBe(409)
  expect(calls.jobs).toHaveLength(0)
})

it("refuses a saved document, and another organisation's", async () => {
  state.document = doc({ status: 'ACCEPTED' })
  expect((await answer()).status).toBe(409)
  state.document = doc({ entityId: 'entity-2' })
  expect((await answer()).status).toBe(403)
  expect(calls.jobs).toHaveLength(0)
})
