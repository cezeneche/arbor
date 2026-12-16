// How the browser sends one document to Arbor.
//
// A Vercel Function refuses a request body over 4.5 MB before any of our code
// runs, and that refusal is plain text, not JSON. So:
// - a file up to DIRECT_UPLOAD_FROM_BYTES goes through /api/documents/upload, as
//   it always has;
// - a larger one is sent straight to storage under a URL the server signs
//   (/start), then registered (/finish), where the server checks its bytes.
// Every failure comes back as a sentence a supplier can act on.
//
// Not Layer 1/2/3: this is transport. It reads nothing and decides nothing about
// the document's content.

import { DOCUMENT_MAX_BYTES } from '@/lib/constants'

/** Comfortably under Vercel's 4.5 MB body limit, multipart overhead included. */
export const DIRECT_UPLOAD_FROM_BYTES = 4 * 1024 * 1024

export type UploadOutcome =
  | { ok: true; documentId: string; status: 'PENDING' | 'REVIEW_REQUIRED'; note?: string }
  | { ok: false; error: string; repeatOf?: EarlierUpload }

/** The organisation's earlier copy of the same file (refocus 4E.9). */
export interface EarlierUpload {
  id: string
  fileName: string
  /** ISO date-time. */
  submittedAt: string
}

export interface UploadMeta {
  documentType: string
  /** yyyy-mm-dd from the date input, if given. */
  reportingPeriodEnd?: string
  /** Keep the file though it repeats an earlier upload. */
  allowRepeat?: boolean
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>

const MAX_MB = Math.round(DOCUMENT_MAX_BYTES / (1024 * 1024))
const NO_CONNECTION = 'The upload did not reach Arbor. Check your connection and try again.'
const TOO_LARGE = `This file is too large to upload. Files can be up to ${MAX_MB} MB.`

async function readBody(res: Response): Promise<Record<string, unknown>> {
  try {
    const body = await res.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function earlierUpload(v: unknown): EarlierUpload | null {
  if (!v || typeof v !== 'object') return null
  const e = v as Record<string, unknown>
  return typeof e.id === 'string' && typeof e.fileName === 'string' && typeof e.submittedAt === 'string'
    ? { id: e.id, fileName: e.fileName, submittedAt: e.submittedAt }
    : null
}

function failure(res: Response, body: Record<string, unknown>): UploadOutcome {
  const repeatOf = body.code === 'ASK_REPEAT' ? earlierUpload(body.earlier) : null
  if (repeatOf) return { ok: false, error: 'This file was already uploaded.', repeatOf }
  if (typeof body.error === 'string' && body.error) return { ok: false, error: body.error }
  if (res.status === 413) return { ok: false, error: TOO_LARGE }
  return { ok: false, error: 'The upload did not finish. Try again.' }
}

function outcome(body: Record<string, unknown>): UploadOutcome {
  const documentId = typeof body.documentId === 'string' ? body.documentId : null
  if (!documentId) return { ok: false, error: 'The upload did not finish. Try again.' }
  const status = body.status === 'REVIEW_REQUIRED' ? 'REVIEW_REQUIRED' : 'PENDING'
  return typeof body.note === 'string'
    ? { ok: true, documentId, status, note: body.note }
    : { ok: true, documentId, status }
}

const isoDate = (d?: string) => (d ? new Date(d).toISOString() : undefined)

async function viaRoute(file: File, meta: UploadMeta, fetchImpl: Fetch): Promise<UploadOutcome> {
  const form = new FormData()
  form.append('file', file)
  form.append('documentType', meta.documentType)
  const end = isoDate(meta.reportingPeriodEnd)
  if (end) form.append('reportingPeriodEnd', end)
  if (meta.allowRepeat) form.append('allowRepeat', 'true')

  const res = await fetchImpl('/api/documents/upload', { method: 'POST', body: form })
  const body = await readBody(res)
  return res.ok ? outcome(body) : failure(res, body)
}

async function viaStorage(file: File, meta: UploadMeta, fetchImpl: Fetch): Promise<UploadOutcome> {
  const json = { 'content-type': 'application/json' }

  const started = await fetchImpl('/api/documents/upload/start', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ fileName: file.name, size: file.size, contentType: file.type }),
  })
  const ticket = await readBody(started)
  if (!started.ok) return failure(started, ticket)
  if (typeof ticket.path !== 'string' || typeof ticket.signedUrl !== 'string') {
    return { ok: false, error: 'The upload did not finish. Try again.' }
  }

  const sent = await fetchImpl(ticket.signedUrl, {
    method: 'PUT',
    headers: { 'content-type': file.type, 'x-upsert': 'false' },
    body: file,
  })
  if (!sent.ok)
    return { ok: false, error: 'The file could not be sent. Check your connection and try again.' }

  const finished = await fetchImpl('/api/documents/upload/finish', {
    method: 'POST',
    headers: json,
    body: JSON.stringify({
      path: ticket.path,
      fileName: file.name,
      documentType: meta.documentType,
      reportingPeriodEnd: isoDate(meta.reportingPeriodEnd),
      ...(meta.allowRepeat ? { allowRepeat: true } : {}),
    }),
  })
  const body = await readBody(finished)
  return finished.ok ? outcome(body) : failure(finished, body)
}

export async function uploadDocument(
  file: File,
  meta: UploadMeta,
  fetchImpl: Fetch = (input, init) => fetch(input, init),
): Promise<UploadOutcome> {
  if (file.size > DOCUMENT_MAX_BYTES) {
    return {
      ok: false,
      error: `This file is larger than ${MAX_MB} MB. Split it into smaller files, or scan it at a lower resolution.`,
    }
  }
  try {
    return file.size > DIRECT_UPLOAD_FROM_BYTES
      ? await viaStorage(file, meta, fetchImpl)
      : await viaRoute(file, meta, fetchImpl)
  } catch {
    return { ok: false, error: NO_CONNECTION }
  }
}
