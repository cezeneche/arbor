// Refocus 4E.12: what an email brought becomes documents within the upload
// allowance, a repeat is kept and marked, and whatever was left out is told to
// the organisation's own users. Nothing goes back to the sender.
jest.mock('@/inngest/client', () => ({
  inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) },
}))
jest.mock('@/lib/layer2/system-actor', () => ({ getSystemUser: async () => ({ id: 'system-1' }) }))
const removed: string[] = []
jest.mock('@/lib/storage', () => ({
  removeStoredDocument: async (p: string) => {
    removed.push(p)
  },
}))
const notified: unknown[] = []
jest.mock('@/lib/notifications', () => ({ sendNotification: async (n: unknown) => notified.push(n) }))
const created: unknown[][] = []
const quotaFrom = { value: Infinity }
jest.mock('@/lib/document-quota', () => {
  class UploadQuotaError extends Error {}
  return {
    UploadQuotaError,
    createDocumentWithinQuota: async (data: { fileName: string }, opts: unknown, repeat: unknown) => {
      if (created.length >= quotaFrom.value)
        throw new UploadQuotaError('Your plan allows no more uploads this month.')
      created.push([data, opts, repeat])
      return { id: `doc-${created.length}`, ...data }
    },
  }
})
jest.mock('@/lib/prisma', () => ({
  prisma: { entity: { findUnique: async () => ({ id: 'entity-1', legalName: 'Acme Ltd' }) } },
}))

import { processInboundEmailFunction } from '../process-inbound-email'

const fn = processInboundEmailFunction as unknown as { handler: (a: unknown) => Promise<unknown> }
const sent: { name: string; data: Record<string, unknown> }[] = []
const run = (data: Record<string, unknown>) =>
  fn.handler({
    event: { data },
    step: {
      run: async (_: string, f: () => unknown) => f(),
      sendEvent: async (_: string, e: { name: string; data: Record<string, unknown> }) => sent.push(e),
    },
  })
const file = (n: number, name = `f${n}.pdf`) => ({
  path: `entity-1/f${n}.pdf`,
  name,
  type: 'application/pdf',
  contentHash: 'a'.repeat(63) + n,
})

beforeEach(() => {
  removed.length = 0
  notified.length = 0
  created.length = 0
  sent.length = 0
  quotaFrom.value = Infinity
})

it('each file becomes a document, read as "Let Arbor decide", with the repeat check', async () => {
  await run({
    entityId: 'entity-1',
    fromEmail: 'a@b.example',
    subject: 'bills',
    files: [file(1)],
    refused: [],
  })
  expect(created[0][0]).toMatchObject({
    entityId: 'entity-1',
    fileName: 'f1.pdf',
    blobUrl: 'entity-1/f1.pdf',
    documentType: 'OTHER',
    submittedById: 'system-1',
    status: 'PENDING',
  })
  expect(created[0][2]).toEqual({ contentHash: file(1).contentHash, allowRepeat: true })
  expect(sent).toEqual([
    {
      name: 'document/uploaded',
      data: { documentId: 'doc-1', entityId: 'entity-1', entityName: 'Acme Ltd', documentType: 'OTHER' },
    },
  ])
  expect(notified).toEqual([])
})

it('past the upload allowance a file is removed and told, not kept', async () => {
  quotaFrom.value = 1
  await run({ entityId: 'entity-1', subject: 'bills', files: [file(1), file(2, 'april.pdf')], refused: [] })
  expect(created).toHaveLength(1)
  expect(removed).toEqual(['entity-1/f2.pdf'])
  expect(notified).toEqual([
    {
      entityId: 'entity-1',
      type: 'EMAIL_NOT_ACCEPTED',
      payload: {
        fromEmail: null,
        subject: 'bills',
        accepted: 1,
        leftOut: [{ name: 'april.pdf', reason: 'Your plan allows no more uploads this month.' }],
      },
    },
  ])
})

it('what the email check left out is told to the organisation, with the sender as given', async () => {
  await run({
    entityId: 'entity-1',
    fromEmail: 'someone@else.example',
    subject: 'files',
    files: [],
    refused: [{ name: 'setup.exe', reason: 'This is a program.' }],
  })
  expect(notified).toEqual([
    {
      entityId: 'entity-1',
      type: 'EMAIL_NOT_ACCEPTED',
      payload: {
        fromEmail: 'someone@else.example',
        subject: 'files',
        accepted: 0,
        leftOut: [{ name: 'setup.exe', reason: 'This is a program.' }],
      },
    },
  ])
})
