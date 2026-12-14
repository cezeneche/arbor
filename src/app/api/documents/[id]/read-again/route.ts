// Read a document again with a newer reader (refocus 4E.10), without a second
// upload. Before saving only. The earlier reading is kept as its own job, marked
// with who set it aside, when, and which reader made it; the new reading is a
// new job.
// A saved document is refused: its records were certified from the earlier
// reading and stay exactly as they are.
import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { inngest } from '@/inngest/client'

export interface ReadAgain {
  /** The user who asked. */
  by: string
  /** ISO date-time. */
  at: string
  earlierJobId: string | null
  earlierReader: string | null
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const { id } = await params

  const document = await prisma.document.findUnique({
    where: { id },
    select: {
      id: true,
      entityId: true,
      status: true,
      documentType: true,
      entity: { select: { legalName: true } },
      extractionJobs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: { id: true, extractorVersion: true, rawOutput: true },
      },
    },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)
  if (document.status === 'ACCEPTED') {
    return err(
      'This document is already saved, and its records stay as they are. To read it again, remove it and upload it again.',
      'ALREADY_CONFIRMED',
      409,
    )
  }
  if (document.status === 'WITHDRAWN') return err('This document was removed.', 'DOCUMENT_WITHDRAWN', 409)
  if (document.status === 'PENDING' || document.status === 'EXTRACTING') {
    return err('It is being read. Try again in a moment.', 'BUSY', 409)
  }

  // Claimed with its status, so two requests at once cannot both start a reading.
  const claimed = await prisma.document.updateMany({
    where: { id, entityId, status: document.status },
    data: { status: 'PENDING' },
  })
  if (claimed.count === 0) return err('It changed meanwhile. Reload and try again.', 'CONFLICT', 409)

  const earlier = document.extractionJobs[0]
  const readAgain: ReadAgain = {
    by: user.id as string,
    at: new Date().toISOString(),
    earlierJobId: earlier?.id ?? null,
    earlierReader: earlier?.extractorVersion ?? null,
  }
  if (earlier) {
    const kept =
      earlier.rawOutput && typeof earlier.rawOutput === 'object' && !Array.isArray(earlier.rawOutput)
        ? (earlier.rawOutput as Prisma.JsonObject)
        : {}
    await prisma.extractionJob.update({
      where: { id: earlier.id },
      data: { rawOutput: { ...kept, setAside: { ...readAgain } } },
    })
  }
  await inngest.send({
    name: 'document/uploaded',
    data: {
      documentId: id,
      entityId,
      entityName: document.entity.legalName,
      documentType: document.documentType,
      readAgain,
    },
  })
  return ok({ reading: true }, 202)
}
