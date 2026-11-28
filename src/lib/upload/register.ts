// Register a stored file as a Document and start reading it.
//
// Shared by both ways a file arrives: through /api/documents/upload (small
// files) and straight to storage then /api/documents/upload/finish (large ones).
// It writes the Document row only. No DataRecord is written here; records come
// later, from extraction and review.

import { prisma } from '@/lib/prisma'
import { ok, err } from '@/lib/api-helpers'
import { inngest } from '@/inngest/client'
import { createDocumentWithinQuota, UploadQuotaError } from '@/lib/document-quota'
import { logError } from '@/lib/log'
import type { SniffedType } from '@/lib/upload/sniff'
import type { DocumentType } from '@/lib/constants'

export interface StoredUpload {
  entityId: string
  userId: string
  fileName: string
  fileType: SniffedType
  /** The storage path, kept as the document's blobUrl. */
  path: string
  documentType: DocumentType
  reportingPeriodEnd?: string
  requestId?: string | null
}

export async function registerStoredDocument(u: StoredUpload) {
  const entity = await prisma.entity.findUnique({ where: { id: u.entityId } })
  if (!entity) return err('Entity not found', 'ENTITY_NOT_FOUND', 404)

  // Counted again inside the write: the caller's check is a fast refusal, this
  // one is binding under concurrent uploads.
  let document: Awaited<ReturnType<typeof createDocumentWithinQuota>>
  try {
    document = await createDocumentWithinQuota({
      entityId: u.entityId,
      fileName: u.fileName,
      fileType: u.fileType,
      documentType: u.documentType,
      blobUrl: u.path,
      submittedById: u.userId,
      status: 'PENDING',
    })
  } catch (e) {
    if (e instanceof UploadQuotaError) return err(e.message, 'PLAN_LIMIT', 402)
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
