import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { authenticateApiKeyRequest } from '@/lib/api-key-auth'
import { err } from '@/lib/api-helpers'
import { inngest } from '@/inngest/client'
import { documentTypeSchema } from '@/lib/constants'
import { assertUploadAllowed } from '@/lib/plan-guard'
import { createDocumentWithinQuota, UploadQuotaError } from '@/lib/document-quota'
import { readStoredDocument } from '@/lib/storage'
import { sha256Hex } from '@/lib/upload/content-hash'

const bodySchema = z.object({
  documentType: documentTypeSchema,
  blobUrl: z.string().min(1),
  fileName: z.string().min(1),
  reportingPeriodEnd: z.string().datetime().optional(),
})

/**
 * A path inside the organisation's own folder and nowhere else (refocus 5.6):
 * each segment after it a plain name. "entity-1/../entity-2/bill.pdf" starts
 * with the right folder but climbs out of it, so starting with it is not enough.
 */
const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,254}$/
function withinOwnFolder(path: string, entityId: string): boolean {
  const [folder, ...rest] = path.split('/')
  return folder === entityId && rest.length > 0 && rest.every(part => PLAIN_NAME.test(part))
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiKeyRequest(req)
  if (!auth.authorized) {
    return err(auth.reason ?? 'Unauthorized', 'UNAUTHORIZED', 401)
  }
  if (auth.scope !== 'READ_WRITE') {
    return err('This API key is read-only', 'FORBIDDEN', 403)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return err('Invalid JSON body', 'INVALID_BODY', 400)
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return err(parsed.error.issues[0]?.message ?? 'Invalid request body', 'VALIDATION_ERROR', 400)
  }

  const { documentType, blobUrl, fileName, reportingPeriodEnd } = parsed.data

  // blobUrl must be a storage path owned by the authenticated entity.
  // Stored paths take the form "{entityId}/{uuid}.{ext}" (src/lib/storage.ts).
  if (!withinOwnFolder(blobUrl, auth.entityId!)) {
    return err('blobUrl does not belong to the authenticated entity', 'FORBIDDEN', 403)
  }

  const entity = await prisma.entity.findUnique({ where: { id: auth.entityId! } })
  if (!entity) return err('Entity not found', 'NOT_FOUND', 404)

  const uploadCheck = await assertUploadAllowed(auth.entityId!)
  if (!uploadCheck.allowed) return err(uploadCheck.reason!, 'PLAN_LIMIT', 402)

  const adminUser = await prisma.user.findFirst({
    where: { entityId: auth.entityId!, role: 'ADMIN' },
    select: { id: true },
  })
  if (!adminUser) return err('No admin user found for entity', 'INTERNAL_ERROR', 500)

  // Fingerprinted like every upload (refocus 4E.9). Nobody is there to ask, so a
  // repeat is kept and marked; the review page says so. A file not stored yet
  // is left for the hourly fill.
  const stored = await readStoredDocument(blobUrl)
  const repeat = stored ? { contentHash: sha256Hex(stored.bytes), allowRepeat: true } : undefined

  // Counted again inside the write: the check above is a fast refusal, this
  // one is binding under concurrent uploads.
  let document: Awaited<ReturnType<typeof createDocumentWithinQuota>>
  try {
    document = await createDocumentWithinQuota(
      {
        entityId: auth.entityId!,
        documentType,
        blobUrl,
        fileName,
        fileType: fileName.split('.').pop() ?? 'pdf',
        submittedById: adminUser.id,
        status: 'PENDING',
      },
      {},
      repeat,
    )
  } catch (e) {
    if (e instanceof UploadQuotaError) return err(e.message, 'PLAN_LIMIT', 402)
    throw e
  }

  await inngest.send({
    name: 'document/uploaded',
    data: {
      documentId: document.id,
      entityId: auth.entityId!,
      entityName: entity.legalName,
      documentType,
      reportingPeriodEnd,
    },
  })

  return NextResponse.json({ documentId: document.id, status: 'PENDING' }, { status: 201 })
}
