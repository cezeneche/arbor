// Finish a direct upload: register a file the browser has put in storage.
//
// The browser is not trusted with anything that matters. The path must be one
// /start would sign for this organisation, it is registered once only, and the
// file is judged by its own bytes: anything too large, unreadable or not the
// type it was signed for is removed from storage and refused.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { assertUploadAllowed } from '@/lib/plan-guard'
import { readStoredDocument, removeStoredDocument } from '@/lib/storage'
import { classifyFile, EXTENSION, isAdmitted, NOT_READ_YET } from '@/lib/upload/file-kinds'
import { registerStoredDocument } from '@/lib/upload/register'
import { sha256Hex } from '@/lib/upload/content-hash'
import { documentTypeSchema, DOCUMENT_MAX_BYTES } from '@/lib/constants'
import { TOO_LARGE_MESSAGE, MISMATCHED_CONTENT_MESSAGE } from '@/lib/upload/messages'
import { REQUEST_ID_HEADER } from '@/lib/request-id'
import { logError } from '@/lib/log'

const bodySchema = z.object({
  path: z.string().max(300),
  fileName: z.string().min(1).max(255),
  documentType: documentTypeSchema,
  reportingPeriodEnd: z.string().datetime().optional(),
  /** Keep it though it repeats an earlier upload (refocus 4E.9). */
  allowRepeat: z.boolean().optional(),
})

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** Only the shape createDocumentUploadUrl signs, inside this organisation's folder. */
export function isSignablePath(path: string, entityId: string): boolean {
  const escaped = entityId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(
    `^${escaped}/${UUID}\\.(pdf|jpg|png|heic|tiff|docx|txt|eml|xlsx|xls|ods|csv|xml|json|edi|dbf)$`,
  ).test(path)
}

export async function POST(req: NextRequest) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!

  const entityId = getSessionUser(session).entityId as string
  if (!entityId) return err('Entity not found for session user', 'NO_ENTITY', 403)

  let body: z.infer<typeof bodySchema>
  try {
    const parsed = bodySchema.safeParse(await req.json())
    if (!parsed.success) return err('Invalid request', 'VALIDATION_ERROR', 400)
    body = parsed.data
  } catch {
    return err('Invalid request body', 'PARSE_ERROR', 400)
  }

  if (!isSignablePath(body.path, entityId)) return err('Invalid upload path', 'BAD_PATH', 400)

  const already = await prisma.document.findFirst({
    where: { entityId, blobUrl: body.path },
    select: { id: true },
  })
  if (already) return err('This file has already been uploaded.', 'ALREADY_REGISTERED', 409)

  const uploadCheck = await assertUploadAllowed(entityId)
  if (!uploadCheck.allowed) return err(uploadCheck.reason!, 'PLAN_LIMIT', 402)

  const stored = await readStoredDocument(body.path)
  if (!stored) return err('The file did not arrive. Upload it again.', 'NOT_STORED', 404)

  const refuse = async (message: string, code: string, status: number) => {
    await removeStoredDocument(body.path).catch(e =>
      logError('upload/finish: could not remove a refused file', e, { path: body.path }),
    )
    return err(message, code, status)
  }

  if (stored.size > DOCUMENT_MAX_BYTES) return refuse(TOO_LARGE_MESSAGE, 'FILE_TOO_LARGE', 413)

  // What the file is, from all its bytes (refocus 4B.2).
  const file = classifyFile(stored.bytes)
  if ('refused' in file) return refuse(file.refused, 'UNSUPPORTED_FILE_TYPE', 415)
  if (!isAdmitted(file.kind)) return refuse(NOT_READ_YET, 'UNSUPPORTED_FILE_TYPE', 415)
  if (!body.path.endsWith(`.${EXTENSION[file.kind]}`)) {
    return refuse(MISMATCHED_CONTENT_MESSAGE, 'UNSUPPORTED_FILE_TYPE', 415)
  }
  const sniffedType = file.mime

  return registerStoredDocument({
    entityId,
    userId: session.user!.id!,
    fileName: body.fileName,
    fileType: sniffedType,
    path: body.path,
    documentType: body.documentType,
    reportingPeriodEnd: body.reportingPeriodEnd,
    requestId: req.headers.get(REQUEST_ID_HEADER),
    contentHash: sha256Hex(stored.bytes),
    allowRepeat: body.allowRepeat,
  })
}
