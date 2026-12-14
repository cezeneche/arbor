// Refocus 4F.4: the original file, served back to its own organisation so a
// value can be shown where it was read. Its type is judged from its bytes.
const state = { document: null as Record<string, unknown> | null }
jest.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => ({ session: { user: { id: 'u1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/prisma', () => ({ prisma: { document: { findFirst: async () => state.document } } }))
const bytes = { value: Buffer.from('%PDF-1.7\n') }
jest.mock('@/lib/storage-retrieval', () => ({ fetchDocumentBytes: async () => bytes.value }))

import { GET } from '../route'

const get = () => GET(new Request('http://arbor.test/x'), { params: Promise.resolve({ id: 'doc-1' }) })

beforeEach(() => {
  state.document = { blobUrl: 'entity-1/a.pdf', fileName: 'bill "march".pdf' }
  bytes.value = Buffer.from('%PDF-1.7\n')
})

it('serves the file to its organisation, typed by its bytes, never cached', async () => {
  const res = await get()
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toBe('application/pdf')
  expect(res.headers.get('cache-control')).toBe('private, no-store')
  expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  expect(res.headers.get('content-disposition')).toBe('inline; filename="bill _march_.pdf"')
})

it("another organisation's document is not found", async () => {
  state.document = null
  expect((await get()).status).toBe(404)
})

it('a stored file of a kind Arbor does not serve inline is sent as a download', async () => {
  bytes.value = Buffer.from('a,b,c\n1,2,3\n')
  const res = await get()
  expect(res.headers.get('content-type')).toBe('application/octet-stream')
  expect(res.headers.get('content-disposition')).toMatch(/^attachment;/)
})
