/**
 * POST /api/v1/documents: registering a file a company's own system has put in
 * storage. Refocus 4E.9: it is fingerprinted like every other upload. Nobody is
 * there to ask, so a repeat is kept and marked; the review page says so.
 */
import { NextRequest } from 'next/server'
import { createHash } from 'node:crypto'

jest.mock('@/lib/api-key-auth', () => ({
  authenticateApiKeyRequest: jest.fn(async () => ({
    authorized: true,
    scope: 'READ_WRITE',
    entityId: 'entity-1',
  })),
}))
jest.mock('@/lib/plan-guard', () => ({ assertUploadAllowed: jest.fn(async () => ({ allowed: true })) }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    entity: { findUnique: jest.fn(async () => ({ id: 'entity-1', legalName: 'Acme Steel Ltd' })) },
    user: { findFirst: jest.fn(async () => ({ id: 'admin-1' })) },
  },
}))
const createDocumentWithinQuota = jest.fn<
  Promise<Record<string, unknown>>,
  [Record<string, unknown>, unknown?, unknown?]
>(async data => ({ id: 'doc-1', ...data }))
jest.mock('@/lib/document-quota', () => ({
  createDocumentWithinQuota: (d: Record<string, unknown>, o?: unknown, r?: unknown) =>
    createDocumentWithinQuota(d, o, r),
  UploadQuotaError: class extends Error {},
}))
const readStoredDocument = jest.fn()
jest.mock('@/lib/storage', () => ({ readStoredDocument: (p: string) => readStoredDocument(p) }))
jest.mock('@/inngest/client', () => ({ inngest: { send: jest.fn(async () => ({})) } }))

import { POST } from '../route'

const BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
const post = () =>
  new NextRequest('http://arbor.test/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({
      documentType: 'ELECTRICITY_BILL',
      blobUrl: 'entity-1/bill.pdf',
      fileName: 'bill.pdf',
    }),
  })

beforeEach(() => jest.clearAllMocks())

it('fingerprints the stored file and keeps a repeat without asking', async () => {
  readStoredDocument.mockResolvedValue({ size: 8, header: BYTES, bytes: BYTES })
  const res = await POST(post())
  expect(res.status).toBe(201)
  expect(createDocumentWithinQuota.mock.calls[0][2]).toEqual({
    contentHash: createHash('sha256').update(BYTES).digest('hex'),
    allowRepeat: true,
  })
})

it('registers as before when nothing is stored there yet, for the hourly fill to mark', async () => {
  readStoredDocument.mockResolvedValue(null)
  const res = await POST(post())
  expect(res.status).toBe(201)
  expect(createDocumentWithinQuota.mock.calls[0][2]).toBeUndefined()
})

// Refocus 5.6: a path that climbs out of the organisation's folder is refused,
// whatever it starts with.
it.each([
  'entity-1/../entity-2/bill.pdf',
  'entity-1/./../entity-2/bill.pdf',
  'entity-1//entity-2/bill.pdf',
  'entity-1/%2e%2e/entity-2/bill.pdf',
  'entity-1/bill.pdf\u0000.png',
])('refuses %s', async blobUrl => {
  const res = await POST(
    new NextRequest('http://arbor.test/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ documentType: 'ELECTRICITY_BILL', blobUrl, fileName: 'bill.pdf' }),
    }),
  )
  expect(res.status).toBe(403)
  expect(createDocumentWithinQuota).not.toHaveBeenCalled()
})
