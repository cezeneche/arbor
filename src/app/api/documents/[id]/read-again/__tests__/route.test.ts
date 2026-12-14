// Refocus 4E.10: read a document again with a newer reader.
// Done when: a photo uploaded before 4D can be read without a second upload,
// and confirmed records do not change.
import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const state = { document: null as Row | null, claim: 1 }
const calls = { updates: [] as Row[], sent: [] as Row[], jobs: [] as Row[], recordWrites: 0 }

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/inngest/client', () => ({ inngest: { send: async (e: Row) => calls.sent.push(e) } }))
const touch = () => {
  calls.recordWrites++
  return {}
}
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: {
      findUnique: async () => state.document,
      updateMany: async (a: Row) => {
        calls.updates.push(a)
        return { count: state.claim }
      },
    },
    extractionJob: {
      update: async (a: Row) => {
        calls.jobs.push(a)
        return {}
      },
    },
    dataRecord: { update: touch, updateMany: touch, create: touch, delete: touch, deleteMany: touch },
  },
}))

import { POST } from '../route'

// A photo uploaded before 4D: the picture could not be read then.
const doc = (o: Row = {}): Row => ({
  id: 'doc-1',
  entityId: 'entity-1',
  status: 'REVIEW_REQUIRED',
  documentType: 'ELECTRICITY_BILL',
  entity: { legalName: 'Acme Ltd' },
  extractionJobs: [{ id: 'job-old', extractorVersion: 'labels+v1', rawOutput: { fields: [] } }],
  ...o,
})
async function readAgain() {
  const res = await POST(new NextRequest('http://arbor.test/x', { method: 'POST' }), {
    params: Promise.resolve({ id: 'doc-1' }),
  })
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = doc()
  state.claim = 1
  calls.updates = []
  calls.sent = []
  calls.jobs = []
  calls.recordWrites = 0
})

it('reads a photo from before 4D again, without a second upload, saying who asked', async () => {
  const { status, body } = await readAgain()
  expect(status).toBe(202)
  expect(body).toEqual({ reading: true })
  expect(calls.updates[0]).toMatchObject({
    where: { id: 'doc-1', entityId: 'entity-1', status: 'REVIEW_REQUIRED' },
    data: { status: 'PENDING' },
  })
  expect(calls.sent[0]).toMatchObject({
    name: 'document/uploaded',
    data: {
      documentId: 'doc-1',
      entityId: 'entity-1',
      documentType: 'ELECTRICITY_BILL',
      readAgain: { by: 'user-1', earlierJobId: 'job-old', earlierReader: 'labels+v1' },
    },
  })
  expect(typeof (calls.sent[0].data as { readAgain: { at: string } }).readAgain.at).toBe('string')
  // The earlier reading is kept, marked with who set it aside.
  expect(calls.jobs).toEqual([
    {
      where: { id: 'job-old' },
      data: {
        rawOutput: {
          fields: [],
          setAside: expect.objectContaining({ by: 'user-1', earlierReader: 'labels+v1' }),
        },
      },
    },
  ])
})

it('a document whose reading failed outright can be read again', async () => {
  state.document = doc({ status: 'REJECTED' })
  expect((await readAgain()).status).toBe(202)
})

it('a saved document is refused, so its confirmed records do not change', async () => {
  state.document = doc({ status: 'ACCEPTED' })
  const { status, body } = await readAgain()
  expect(status).toBe(409)
  expect(body.code).toBe('ALREADY_CONFIRMED')
  expect(calls.updates).toHaveLength(0)
  expect(calls.sent).toHaveLength(0)
  expect(calls.jobs).toHaveLength(0)
  expect(calls.recordWrites).toBe(0)
})

it('a removed document, or one being read, is refused', async () => {
  state.document = doc({ status: 'WITHDRAWN' })
  expect((await readAgain()).status).toBe(409)
  state.document = doc({ status: 'EXTRACTING' })
  expect((await readAgain()).status).toBe(409)
  state.document = doc({ status: 'PENDING' })
  expect((await readAgain()).status).toBe(409)
  expect(calls.sent).toHaveLength(0)
})

it("another organisation's document is refused", async () => {
  state.document = doc({ entityId: 'entity-2' })
  expect((await readAgain()).status).toBe(403)
})

it('two at once start one reading', async () => {
  state.claim = 0
  expect((await readAgain()).status).toBe(409)
  expect(calls.sent).toHaveLength(0)
})
