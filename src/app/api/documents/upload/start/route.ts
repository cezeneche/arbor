// Start a direct upload: sign a storage path for a file too large to pass
// through a Vercel Function (over 4.5 MB). Nothing is registered here; the
// browser PUTs the file to the signed URL, then calls /finish.

import { NextRequest } from 'next/server'
import { z } from 'zod'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { assertUploadAllowed } from '@/lib/plan-guard'
import { createDocumentUploadUrl } from '@/lib/storage'
import { DOCUMENT_MAX_BYTES, ALLOWED_MIME_TYPES } from '@/lib/constants'
import { TOO_LARGE_MESSAGE, UNSUPPORTED_TYPE_MESSAGE } from '@/lib/upload/messages'
import type { SniffedType } from '@/lib/upload/sniff'

const bodySchema = z.object({
  fileName: z.string().min(1).max(255),
  size: z.number().int().positive(),
  contentType: z.string().max(100),
})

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

  if (body.size > DOCUMENT_MAX_BYTES) return err(TOO_LARGE_MESSAGE, 'FILE_TOO_LARGE', 413)
  if (!ALLOWED_MIME_TYPES.has(body.contentType))
    return err(UNSUPPORTED_TYPE_MESSAGE, 'UNSUPPORTED_FILE_TYPE', 415)

  const uploadCheck = await assertUploadAllowed(entityId)
  if (!uploadCheck.allowed) return err(uploadCheck.reason!, 'PLAN_LIMIT', 402)

  const { path, signedUrl } = await createDocumentUploadUrl(entityId, body.contentType as SniffedType)
  return ok({ path, signedUrl })
}
