// Register a stored file as a Document and start reading it.
//
// Shared by both ways a file arrives: through /api/documents/upload (small
// files) and straight to storage then /api/documents/upload/finish (large ones).
// It writes the Document row only. No DataRecord is written here; records come
// later, from extraction and review.

import { prisma } from '@/lib/prisma'
import { ok, err } from '@/lib/api-helpers'
import { inngest } from '@/inngest/client'
import { createDocumentWithinQuota, RepeatedFile, UploadQuotaError } from '@/lib/document-quota'
import { removeStoredDocument } from '@/lib/storage'
import { NextResponse } from 'next/server'
import { logError } from '@/lib/log'
import type { DocumentType } from '@/lib/constants'

export interface StoredUpload {
  entityId: string
  userId: string
  fileName: string
  fileType: string
  /** The storage path, kept as the document's blobUrl. */
  path: string
  documentType: DocumentType
  reportingPeriodEnd?: string
  requestId?: string | null
  /** The SHA-256 of the file's bytes, to notice a file already uploaded (refocus 4E.9). */
  contentHash: string
  /** The person was told it repeats an earlier file and chose to keep it. */
  allowRepeat?: boolean
}

/**
 * 409 ASK_REPEAT: the organisation already has this file. The stored copy is
 * removed, so saying "Skip" leaves nothing behind; "Upload anyway" sends it again.
 */
async function askAboutRepeat(u: StoredUpload, e: RepeatedFile) {
  await removeStoredDocument(u.path).catch(r =>
    logError('upload: could not remove a repeated file', r, { requestId: u.requestId, path: u.path }),
  )
  return NextResponse.json(
    {
      error: 'This file was already uploaded.',
      code: 'ASK_REPEAT',
      earlier: {
        id: e.earlier.id,
        fileName: e.earlier.fileName,
        submittedAt: e.earlier.submittedAt.toISOString(),
      },
    },
    { status: 409 },
  )
}

export async function registerStoredDocument(u: StoredUpload) {
  const entity = await prisma.entity.findUnique({ where: { id: u.entityId } })
  if (!entity) return err('Entity not found', 'ENTITY_NOT_FOUND', 404)

  // Counted again inside the write: the caller's check is a fast refusal, this
  // one is binding under concurrent uploads.
  let document: Awaited<ReturnType<typeof createDocumentWithinQuota>>
  try {
    document = await createDocumentWithinQuota(
      {
        entityId: u.entityId,
        fileName: u.fileName,
        fileType: u.fileType,
        documentType: u.documentType,
        blobUrl: u.path,
        submittedById: u.userId,
        status: 'PENDING',
      },
      {},
      { contentHash: u.contentHash, allowRepeat: u.allowRepeat === true },
    )
  } catch (e) {
    if (e instanceof UploadQuotaError) return err(e.message, 'PLAN_LIMIT', 402)
    if (e instanceof RepeatedFile) return askAboutRepeat(u, e)
    throw e
  }

  try {
    await inngest.send({
      name: 'document/uploaded',
      data: {
        documentId: document.id,
        entityId: u.entityId,
        entityName: entity.legalName,
        documentType: u.documentType,
        reportingPeriodEnd: u.reportingPeriodEnd,
      },
    })
  } catch (e) {
    // The file is stored, but nothing is going to read it. Left as PENDING the
    // document sits in the list saying "Reading your document…" for ever, and the
    // user has no way to tell that nothing is happening. Mark it so the state is
    // the truth and the sweeper can pick it up.
    logError('upload: inngest.send failed', e, { requestId: u.requestId, documentId: document.id })
    await prisma.document
      .update({ where: { id: document.id }, data: { status: 'REVIEW_REQUIRED' } })
      .catch(() => {})
    return ok(
      {
        documentId: document.id,
        status: 'REVIEW_REQUIRED',
        note: 'Your document was saved, but reading it could not be started. Try again from your documents list.',
      },
      201,
    )
  }

  return ok({ documentId: document.id, status: 'PENDING' }, 201)
}
