/**
 * Direct upload: start (a signed storage URL) and finish (register what arrived).
 *
 * Files over 4.5 MB cannot pass through a Vercel Function, so the browser sends
 * them to storage itself. The server still decides everything that matters:
 * - start checks the caller may upload, the size and the declared type, and signs
 *   a path inside the caller's own organisation;
 * - finish accepts only such a path, only once, and judges the file by its bytes
 *   (as the ordinary route does), removing anything that fails.
 */

const session = { user: { id: 'user-1', entityId: 'entity-1', role: 'CONTRIBUTOR' } }
jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: jest.fn(async () => ({ session, response: null })),
}))

const assertUploadAllowed = jest.fn<Promise<{ allowed: boolean; reason?: string }>, [string]>(async () => ({
  allowed: true,
}))
jest.mock('@/lib/plan-guard', () => ({ assertUploadAllowed: (id: string) => assertUploadAllowed(id) }))

const createDocumentWithinQuota = jest.fn<
  Promise<Record<string, unknown>>,
  [Record<string, unknown>, unknown?, unknown?]
>(async data => ({ id: 'doc-1', ...data }))
jest.mock('@/lib/document-quota', () => {
  class RepeatedFile extends Error {
    constructor(readonly earlier: { id: string; fileName: string; submittedAt: Date }) {
      super('This file was already uploaded.')
    }
  }
  return {
    createDocumentWithinQuota: (d: Record<string, unknown>, o?: unknown, r?: unknown) =>
      createDocumentWithinQuota(d, o, r),
    UploadQuotaError: class extends Error {},
    RepeatedFile,
  }
})

const documentFindFirst = jest.fn<Promise<unknown>, [unknown]>(async () => null as unknown)
jest.mock('@/lib/prisma', () => ({
  prisma: {
    entity: { findUnique: jest.fn(async () => ({ id: 'entity-1', legalName: 'Acme Steel Ltd' })) },
    document: { findFirst: (a: unknown) => documentFindFirst(a), update: jest.fn(async () => ({})) },
  },
}))

const createDocumentUploadUrl = jest.fn(async (entityId: string, type: string) => ({
  path: `${entityId}/11111111-2222-4333-8444-555555555555.${type === 'application/pdf' ? 'pdf' : 'png'}`,
  signedUrl: 'https://project.supabase.co/storage/v1/object/upload/sign/documents/x?token=t',
}))
const readStoredDocument = jest.fn()
const removeStoredDocument = jest.fn<Promise<void>, [string]>(async () => undefined)
jest.mock('@/lib/storage', () => ({
  createDocumentUploadUrl: (e: string, t: string) => createDocumentUploadUrl(e, t),
  readStoredDocument: (p: string) => readStoredDocument(p),
  removeStoredDocument: (p: string) => removeStoredDocument(p),
  storeDocument: jest.fn(),
}))

const send = jest.fn<Promise<unknown>, [unknown]>(async () => ({}))
jest.mock('@/inngest/client', () => ({ inngest: { send: (e: unknown) => send(e) } }))

import { POST as start } from '../start/route'
import { POST as finish } from '../finish/route'
import { NextRequest } from 'next/server'

const post = (body: unknown) =>
  new NextRequest('http://arbor.test/api/documents/upload/x', { method: 'POST', body: JSON.stringify(body) })

// What storage returns: the size, and all the bytes (judged whole, refocus 4B.2).
const stored = (s: { size: number; header: Uint8Array }) => ({ ...s, bytes: s.header })
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
const PATH = 'entity-1/11111111-2222-4333-8444-555555555555.pdf'

beforeEach(() => {
  jest.clearAllMocks()
  documentFindFirst.mockResolvedValue(null)
  readStoredDocument.mockResolvedValue(stored({ size: 6_000_000, header: PDF }))
})

describe('POST /api/documents/upload/start', () => {
  it("signs a path inside the caller's organisation", async () => {
    const res = await start(post({ fileName: 'bill.pdf', size: 6_000_000, contentType: 'application/pdf' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.path.startsWith('entity-1/')).toBe(true)
    expect(body.signedUrl).toContain('token=')
    expect(createDocumentUploadUrl).toHaveBeenCalledWith('entity-1', 'application/pdf')
  })

  it('refuses a file over 50 MB before signing anything', async () => {
    const res = await start(
      post({ fileName: 'big.pdf', size: 51 * 1024 * 1024, contentType: 'application/pdf' }),
    )
    expect(res.status).toBe(413)
    expect(createDocumentUploadUrl).not.toHaveBeenCalled()
  })

  // Refocus 4B.10, 4B.11: Word, text and saved emails are admitted; an .eml
  // often arrives with no declared type, so its name decides the path.
  it('signs a saved email by its name when the browser declares no type', async () => {
    const res = await start(post({ fileName: 'shipment.eml', size: 6_000_000, contentType: '' }))
    expect(res.status).toBe(200)
    expect(createDocumentUploadUrl).toHaveBeenCalledWith('entity-1', 'message/rfc822')
  })

  it('refuses a type arbor does not read', async () => {
    const res = await start(
      // Old Word files have no safe free reader (4B.1).
      post({ fileName: 'letter.doc', size: 6_000_000, contentType: 'application/msword' }),
    )
    expect(res.status).toBe(415)
    expect(createDocumentUploadUrl).not.toHaveBeenCalled()
  })

  it('refuses when the plan allows no more uploads', async () => {
    assertUploadAllowed.mockResolvedValueOnce({ allowed: false, reason: 'Monthly upload limit reached.' })
    const res = await start(post({ fileName: 'bill.pdf', size: 6_000_000, contentType: 'application/pdf' }))
    expect(res.status).toBe(402)
    expect(createDocumentUploadUrl).not.toHaveBeenCalled()
  })
})

describe('POST /api/documents/upload/finish', () => {
  const body = { path: PATH, fileName: 'bill.pdf', documentType: 'ELECTRICITY_BILL' }

  it('registers the stored file and starts reading it', async () => {
    const res = await finish(post(body))
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ documentId: 'doc-1', status: 'PENDING' })
    expect(createDocumentWithinQuota.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        entityId: 'entity-1',
        blobUrl: PATH,
        fileType: 'application/pdf',
        status: 'PENDING',
      }),
    )
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'document/uploaded',
        data: expect.objectContaining({ documentId: 'doc-1' }),
      }),
    )
  })

  it("refuses another organisation's path", async () => {
    const res = await finish(post({ ...body, path: 'entity-2/11111111-2222-4333-8444-555555555555.pdf' }))
    expect(res.status).toBe(400)
    expect(readStoredDocument).not.toHaveBeenCalled()
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  it('refuses a path that is not one start would sign', async () => {
    const res = await finish(post({ ...body, path: 'entity-1/../entity-2/x.pdf' }))
    expect(res.status).toBe(400)
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  it('registers a stored file only once', async () => {
    documentFindFirst.mockResolvedValueOnce({ id: 'doc-0' })
    const res = await finish(post(body))
    expect(res.status).toBe(409)
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  it('says so when the file never arrived', async () => {
    readStoredDocument.mockResolvedValueOnce(null)
    const res = await finish(post(body))
    expect(res.status).toBe(404)
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  it('removes and refuses a file whose bytes are not a PDF, JPEG or PNG', async () => {
    readStoredDocument.mockResolvedValueOnce(
      stored({ size: 6_000_000, header: new Uint8Array([0x4d, 0x5a, 0, 0]) }),
    )
    const res = await finish(post(body))
    expect(res.status).toBe(415)
    expect(removeStoredDocument).toHaveBeenCalledWith(PATH)
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  // Refocus 4B.2: the refusal says what the file is, in plain words.
  it('says a renamed program is a program', async () => {
    readStoredDocument.mockResolvedValueOnce(
      stored({
        size: 6_000_000,
        header: new Uint8Array([0x4d, 0x5a, 0x90, 0]),
      }),
    )
    const res = await finish(post(body))
    expect(res.status).toBe(415)
    expect((await res.json()).error).toMatch(/This is a program/)
  })

  it('says a web page named as a data file is a web page', async () => {
    readStoredDocument.mockResolvedValueOnce(
      stored({
        size: 600,
        header: new TextEncoder().encode('<!DOCTYPE html><html>'),
      }),
    )
    const res = await finish(post(body))
    expect(res.status).toBe(415)
    expect((await res.json()).error).toMatch(/web page/)
  })

  it('removes and refuses a file whose bytes do not match the type it was signed for', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    readStoredDocument.mockResolvedValueOnce(stored({ size: 6_000_000, header: png }))
    const res = await finish(post(body))
    expect(res.status).toBe(415)
    expect(removeStoredDocument).toHaveBeenCalledWith(PATH)
  })

  it('removes and refuses a stored file over 50 MB', async () => {
    readStoredDocument.mockResolvedValueOnce(stored({ size: 60 * 1024 * 1024, header: PDF }))
    const res = await finish(post(body))
    expect(res.status).toBe(413)
    expect(removeStoredDocument).toHaveBeenCalledWith(PATH)
    expect(createDocumentWithinQuota).not.toHaveBeenCalled()
  })

  // refocus 4E.9: the same file again is noticed before it is kept twice.
  it('checks the file against earlier uploads by its SHA-256', async () => {
    await finish(post(body))
    const repeat = createDocumentWithinQuota.mock.calls[0][2] as {
      contentHash: string
      allowRepeat?: boolean
    }
    // sha256 of the eight PDF bytes above
    expect(repeat.contentHash).toMatch(/^[0-9a-f]{64}$/)
    expect(repeat.allowRepeat).toBe(false)
  })

  it('asks before keeping a file already uploaded, and removes the stored copy', async () => {
    const { RepeatedFile } = jest.requireMock('@/lib/document-quota') as {
      RepeatedFile: new (e: { id: string; fileName: string; submittedAt: Date }) => Error
    }
    createDocumentWithinQuota.mockRejectedValueOnce(
      new RepeatedFile({ id: 'doc-0', fileName: 'march.pdf', submittedAt: new Date('2026-12-01T09:00:00Z') }),
    )
    const res = await finish(post(body))
    expect(res.status).toBe(409)
    const out = await res.json()
    expect(out.code).toBe('ASK_REPEAT')
    expect(out.earlier).toEqual({
      id: 'doc-0',
      fileName: 'march.pdf',
      submittedAt: '2026-12-01T09:00:00.000Z',
    })
    expect(removeStoredDocument).toHaveBeenCalledWith(PATH)
    expect(send).not.toHaveBeenCalled()
  })

  it('keeps it when the person says to', async () => {
    await finish(post({ ...body, allowRepeat: true }))
    const repeat = createDocumentWithinQuota.mock.calls[0][2] as { allowRepeat?: boolean }
    expect(repeat.allowRepeat).toBe(true)
  })
})
