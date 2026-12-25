// A person says a file arbor thought held several documents is one (refocus
// 4E.11). The answer, with who gave it and when, is kept on the reading it
// answers, so a later reading asks again. Before saving only.
import { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { severalUnanswered } from '@/lib/extraction/several-documents'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const user = getSessionUser(session)
  const { id } = await params

  const document = await prisma.document.findUnique({
    where: { id },
    select: {
      entityId: true,
      status: true,
      extractionJobs: { orderBy: { startedAt: 'desc' }, take: 1, select: { id: true, rawOutput: true } },
    },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== user.entityId) return err('Access denied', 'FORBIDDEN', 403)
  if (document.status !== 'REVIEW_REQUIRED') {
    return err('This document cannot be changed now.', 'NOT_IN_REVIEW', 409)
  }
  const job = document.extractionJobs[0]
  const several = job ? severalUnanswered(job.rawOutput) : null
  if (!job || !several) return err('There is nothing to answer.', 'NOTHING_TO_ANSWER', 409)

  const raw = job.rawOutput as Prisma.JsonObject
  await prisma.extractionJob.update({
    where: { id: job.id },
    data: {
      rawOutput: {
        ...raw,
        severalDocuments: {
          ...several,
          oneDocument: { by: user.id as string, at: new Date().toISOString() },
        },
      } as unknown as Prisma.InputJsonValue,
    },
  })
  return ok({ oneDocument: true })
}
