import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { z } from 'zod'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { err } from '@/lib/api-helpers'
import { storeDocument } from '@/lib/storage'
import { classifyFile, isAdmitted, NOT_READ_YET } from '@/lib/upload/file-kinds'
import { documentTypeSchema, DOCUMENT_MAX_BYTES } from '@/lib/constants'
import { TOO_LARGE_MESSAGE } from '@/lib/upload/messages'
import { assertUploadAllowed } from '@/lib/plan-guard'
import { registerStoredDocument } from '@/lib/upload/register'
import { sha256Hex } from '@/lib/upload/content-hash'
import { REQUEST_ID_HEADER } from '@/lib/request-id'

const bodySchema = z.object({
  documentType: documentTypeSchema,
  reportingPeriodEnd: z.string().datetime().optional(),
})

export async function POST(req: NextRequest) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!

  const entityId = getSessionUser(session).entityId as string
  if (!entityId) return err('Entity not found for session user', 'NO_ENTITY', 403)

  const uploadCheck = await assertUploadAllowed(entityId)
  if (!uploadCheck.allowed) return err(uploadCheck.reason!, 'PLAN_LIMIT', 402)

  let file: File | null = null
  let documentType: z.infer<typeof documentTypeSchema>
  let reportingPeriodEnd: string | undefined
  let allowRepeat = false

  try {
    const formData = await req.formData()
    file = formData.get('file') as File | null
    const meta = bodySchema.safeParse({
      documentType: formData.get('documentType'),
      reportingPeriodEnd: formData.get('reportingPeriodEnd') ?? undefined,
    })
    if (!meta.success) return err('Invalid metadata', 'VALIDATION_ERROR', 400)
    documentType = meta.data.documentType
    reportingPeriodEnd = meta.data.reportingPeriodEnd
    // The person was told this file repeats an earlier one and chose to keep it (refocus 4E.9).
    allowRepeat = formData.get('allowRepeat') === 'true'
  } catch {
    return err('Invalid request body', 'PARSE_ERROR', 400)
  }

  if (!file) return err('No file provided', 'NO_FILE', 400)
  if (file.size > DOCUMENT_MAX_BYTES) return err(TOO_LARGE_MESSAGE, 'FILE_TOO_LARGE', 413)
  // What the file is, from its bytes, never its name or declared type (refocus 4B.2).
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = classifyFile(bytes)
  if ('refused' in kind) return err(kind.refused, 'UNSUPPORTED_FILE_TYPE', 415)
  if (!isAdmitted(kind.kind)) return err(NOT_READ_YET, 'UNSUPPORTED_FILE_TYPE', 415)
  const sniffedType = kind.mime

  const { url } = await storeDocument(file, entityId, sniffedType)

  return registerStoredDocument({
    entityId,
    userId: session.user!.id!,
    fileName: file.name,
    fileType: sniffedType,
    path: url,
    documentType,
    reportingPeriodEnd,
    requestId: req.headers.get(REQUEST_ID_HEADER),
    contentHash: sha256Hex(bytes),
    allowRepeat,
  })
}
