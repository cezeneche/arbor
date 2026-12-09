// Refocus 4B.2: what a stored file is comes from its bytes. The storage
// service's content type is whatever the uploader declared, and an unknown one
// used to be read as a JPEG.
let stored: { type: string; bytes: Uint8Array } = { type: '', bytes: new Uint8Array() }
jest.mock('../supabase-admin', () => ({
  DOCUMENTS_BUCKET: 'documents',
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({
        download: async () => ({
          data: { type: stored.type, arrayBuffer: async () => stored.bytes.buffer },
          error: null,
        }),
      }),
    },
  }),
}))

import { fetchDocumentAsBase64 } from '../storage-retrieval'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const PDF = new TextEncoder().encode('%PDF-1.7\n')

it('reads the type from the bytes, whatever the storage service says', async () => {
  stored = { type: 'application/octet-stream', bytes: PNG }
  expect((await fetchDocumentAsBase64('e1/a.png')).mediaType).toBe('image/png')
  stored = { type: 'image/jpeg', bytes: PDF }
  expect((await fetchDocumentAsBase64('e1/a.pdf')).mediaType).toBe('application/pdf')
})

it('never takes an unknown file for a JPEG', async () => {
  stored = { type: 'application/octet-stream', bytes: new Uint8Array([0, 1, 2, 3, 250, 0]) }
  await expect(fetchDocumentAsBase64('e1/a.bin')).rejects.toThrow(/not a kind of file Arbor reads/)
})
