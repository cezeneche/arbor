// Change what kind of document this is, and read it again as that kind
// (refocus 4E.7). Before saving only: the earlier reading is kept, and a new
// one is made. After saving, the records were certified as the old kind, so
// the document is removed and uploaded again instead.
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { DocumentType } from '@prisma/client'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { inngest } from '@/inngest/client'
import { typeName } from '@/lib/extraction/document-type'

const bodySchema = z.object({ documentType: z.nativeEnum(DocumentType) })

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Choose a kind of document.', 'VALIDATION_ERROR', 400)
  const documentType = parsed.data.documentType

  const document = await prisma.document.findUnique({
    where: { id },
    select: {
      id: true,
      entityId: true,
      status: true,
      documentType: true,
      entity: { select: { legalName: true } },
    },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)
  if (document.status === 'ACCEPTED' || document.status === 'WITHDRAWN') {
    return err(
      `This document is already saved. Remove it, then upload it again as ${typeName(documentType)}.`,
      'ALREADY_CONFIRMED',
      409,
    )
  }
  if (document.status === 'EXTRACTING') return err('It is being read. Try again in a moment.', 'BUSY', 409)

  // Claimed with its status, so two changes at once cannot both start a reading.
  const claimed = await prisma.document.updateMany({
    where: { id, entityId, status: document.status },
    data: { documentType, status: 'PENDING' },
  })
  if (claimed.count === 0) return err('It changed meanwhile. Reload and try again.', 'CONFLICT', 409)

  await inngest.send({
    name: 'document/uploaded',
    data: { documentId: id, entityId, entityName: document.entity.legalName, documentType },
  })
  return ok({ documentType, reading: true }, 202)
}
