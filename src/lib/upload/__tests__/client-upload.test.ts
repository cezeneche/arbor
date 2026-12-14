/**
 * uploadDocument: how the browser sends one document.
 *
 * A Vercel Function refuses a request body over 4.5 MB before any of our code
 * runs, and its refusal is not JSON. Sending every file through the upload route
 * therefore failed for any scan over 4.5 MB, and the screen said "Network error."
 * Small files keep the route; larger ones go straight to storage under a signed
 * URL and are then registered. Every failure reads as plain English.
 */
import { uploadDocument, DIRECT_UPLOAD_FROM_BYTES } from '../client'
import { DOCUMENT_MAX_BYTES } from '@/lib/constants'

function fileOfSize(size: number, type = 'application/pdf', name = 'bill.pdf'): File {
  const f = new File(['%PDF'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as unknown as Response
const notJson = (status: number) =>
  ({
    ok: false,
    status,
    json: async () => {
      throw new SyntaxError('Unexpected token R')
    },
  }) as unknown as Response

const meta = { documentType: 'ELECTRICITY_BILL' }

describe('uploadDocument', () => {
  it('sends a small file through the upload route, as before', async () => {
    const fetchImpl = jest.fn<Promise<Response>, [string, RequestInit?]>(async () =>
      json(201, { documentId: 'doc-1', status: 'PENDING' }),
    )
    const out = await uploadDocument(fileOfSize(1_000_000), meta, fetchImpl)
    expect(out).toEqual({ ok: true, documentId: 'doc-1', status: 'PENDING' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/documents/upload')
  })

  it('sends a file over the threshold straight to storage, then registers it', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        json(200, { path: 'e-1/abc.pdf', signedUrl: 'https://x.supabase.co/sign?token=t' }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce(json(201, { documentId: 'doc-2', status: 'PENDING' }))
    const big = fileOfSize(DIRECT_UPLOAD_FROM_BYTES + 1)
    const out = await uploadDocument(
      big,
      { documentType: 'GAS_BILL', reportingPeriodEnd: '2026-09-30' },
      fetchImpl,
    )

    expect(out).toEqual({ ok: true, documentId: 'doc-2', status: 'PENDING' })
    const [start, put, finish] = fetchImpl.mock.calls
    expect(start[0]).toBe('/api/documents/upload/start')
    expect(JSON.parse(start[1].body)).toEqual({
      fileName: 'bill.pdf',
      size: big.size,
      contentType: 'application/pdf',
    })
    expect(put[0]).toBe('https://x.supabase.co/sign?token=t')
    expect(put[1]).toMatchObject({ method: 'PUT', body: big })
    expect(finish[0]).toBe('/api/documents/upload/finish')
    expect(JSON.parse(finish[1].body)).toEqual({
      path: 'e-1/abc.pdf',
      fileName: 'bill.pdf',
      documentType: 'GAS_BILL',
      reportingPeriodEnd: new Date('2026-09-30').toISOString(),
    })
  })

  it('refuses a file over the limit without sending anything', async () => {
    const fetchImpl = jest.fn()
    const out = await uploadDocument(fileOfSize(DOCUMENT_MAX_BYTES + 1), meta, fetchImpl)
    expect(out.ok).toBe(false)
    expect(!out.ok && out.error).toMatch(/larger than 50 MB/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('explains a refusal that is not JSON instead of calling it a network error', async () => {
    const out = await uploadDocument(
      fileOfSize(1_000),
      meta,
      jest.fn(async () => notJson(413)),
    )
    expect(out.ok).toBe(false)
    expect(!out.ok && out.error).not.toMatch(/network/i)
    expect(!out.ok && out.error).toMatch(/too large/i)
  })

  it("passes on the server's own reason when it gives one", async () => {
    const out = await uploadDocument(
      fileOfSize(1_000),
      meta,
      jest.fn(async () => json(402, { error: 'Monthly upload limit reached.' })),
    )
    expect(out).toEqual({ ok: false, error: 'Monthly upload limit reached.' })
  })

  it('says the connection failed when the request never arrives', async () => {
    const out = await uploadDocument(
      fileOfSize(1_000),
      meta,
      jest.fn(async () => {
        throw new TypeError('Failed to fetch')
      }),
    )
    expect(out.ok).toBe(false)
    expect(!out.ok && out.error).toMatch(/check your connection/i)
  })

  it('does not register a large file whose transfer to storage failed', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        json(200, { path: 'e-1/abc.pdf', signedUrl: 'https://x.supabase.co/sign?token=t' }),
      )
      .mockResolvedValueOnce({ ok: false, status: 400 } as Response)
    const out = await uploadDocument(fileOfSize(DIRECT_UPLOAD_FROM_BYTES + 1), meta, fetchImpl)
    expect(out.ok).toBe(false)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('keeps a note when the file was saved but reading could not start', async () => {
    const out = await uploadDocument(
      fileOfSize(1_000),
      meta,
      jest.fn(async () =>
        json(201, { documentId: 'doc-3', status: 'REVIEW_REQUIRED', note: 'Reading could not be started.' }),
      ),
    )
    expect(out).toEqual({
      ok: true,
      documentId: 'doc-3',
      status: 'REVIEW_REQUIRED',
      note: 'Reading could not be started.',
    })
  })

  // refocus 4E.9
  it('says which earlier file this one repeats', async () => {
    const out = await uploadDocument(
      fileOfSize(1_000),
      meta,
      jest.fn(async () =>
        json(409, {
          error: 'This file was already uploaded.',
          code: 'ASK_REPEAT',
          earlier: { id: 'doc-0', fileName: 'march.pdf', submittedAt: '2026-12-01T09:00:00.000Z' },
        }),
      ),
    )
    expect(out).toEqual({
      ok: false,
      error: 'This file was already uploaded.',
      repeatOf: { id: 'doc-0', fileName: 'march.pdf', submittedAt: '2026-12-01T09:00:00.000Z' },
    })
  })

  it('sends "keep it anyway" with a small file', async () => {
    const fetchImpl = jest.fn<Promise<Response>, [string, RequestInit?]>(async () =>
      json(201, { documentId: 'doc-4', status: 'PENDING' }),
    )
    await uploadDocument(fileOfSize(1_000), { ...meta, allowRepeat: true }, fetchImpl)
    expect((fetchImpl.mock.calls[0][1]!.body as FormData).get('allowRepeat')).toBe('true')
  })

  it('sends "keep it anyway" with a large file', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        json(200, { path: 'e-1/abc.pdf', signedUrl: 'https://x.supabase.co/sign?token=t' }),
      )
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce(json(201, { documentId: 'doc-5', status: 'PENDING' }))
    await uploadDocument(fileOfSize(DIRECT_UPLOAD_FROM_BYTES + 1), { ...meta, allowRepeat: true }, fetchImpl)
    expect(JSON.parse(fetchImpl.mock.calls[2][1].body).allowRepeat).toBe(true)
  })
})
