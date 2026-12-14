// Finish organising a document saved before typed records (refocus 4C.7).
//
// The person has checked the document's references, dates and names on the
// review screen; this saves them as typed facts under the document's event.
// Its figures are not touched: they keep their records and their hashes.
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { TrustTier } from '@prisma/client'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { runSerializable } from '@/lib/layer2/serializable'
import { documentPeriod } from '@/lib/review/review-policy'
import { documentIdentity, isCertificateIdentity } from '@/lib/layer2/confirm/identity'
import { factsFromConfirmed } from '@/lib/layer2/confirm/facts'
import { parseLineItems, planLineItems } from '@/lib/layer2/confirm/lines'
import { AlreadyOrganised, NotOrganisable, writeOrganisation } from '@/lib/layer2/confirm/organise'
import { TypedRecordError } from '@/lib/layer2/typed-writer'
import { tableKindOf } from '@/lib/sheets/read-sheet'

const bodySchema = z.object({
  context: z.array(z.object({ fieldName: z.string(), confirmedValue: z.string() })).min(1),
})

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!

  const entityId = getSessionUser(session).entityId as string
  const { id: documentId } = await params

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      extractionJobs: { orderBy: { completedAt: 'desc' }, take: 1, include: { extractedFields: true } },
      dataRecords: {
        where: { isActive: true },
        select: { trustTier: true, periodStart: true, periodEnd: true },
      },
    },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)
  if (document.status !== 'ACCEPTED') {
    return err('Only a saved document can be organised.', 'NOT_SAVED', 409)
  }

  const confirmed = new Map(parsed.data.context.map(c => [c.fieldName, c.confirmedValue]))

  // The document is as trusted as the figures it was saved with: Verified only
  // if every one of them is.
  const records = document.dataRecords
  // Never Verified from a spreadsheet or export (O4; refocus 4B.8).
  let documentTier: TrustTier =
    records.length > 0 && records.every(r => r.trustTier === 'A') && !tableKindOf(document.fileType)
      ? TrustTier.A
      : TrustTier.B

  const own = documentPeriod(Object.fromEntries(confirmed), { documentType: document.documentType })
  const period = records.length
    ? {
        start: new Date(Math.min(...records.map(r => r.periodStart.getTime()))),
        end: new Date(Math.max(...records.map(r => r.periodEnd.getTime()))),
      }
    : own
      ? { start: own.periodStart, end: own.periodEnd }
      : null
  const identity = documentIdentity(
    document.documentType,
    confirmed,
    period ?? { start: new Date(), end: new Date() },
  )

  // A certificate already saved from another document is counted twice: Declared.
  if (identity && isCertificateIdentity(identity.identity)) {
    const elsewhere = await prisma.event.count({
      where: { entityId, isActive: true, identity: identity.identity, documentId: { not: documentId } },
    })
    if (elsewhere > 0) documentTier = TrustTier.B
  }

  const job = document.extractionJobs[0]
  const { facts } = factsFromConfirmed({
    confirmed,
    extracted: new Map(
      (job?.extractedFields ?? []).map(f => [
        f.fieldName,
        { rawValue: f.rawValue, sourceText: f.sourceText, confidenceScore: f.confidenceScore },
      ]),
    ),
    documentTier,
  })
  // Its lines too (refocus 4E.1): a document saved before lines were kept gains them.
  const readLineField = (job?.extractedFields ?? []).find(f => f.fieldName === 'line_items')
  const lines = planLineItems({
    documentType: document.documentType,
    documentId,
    identity: identity?.identity ?? null,
    lines: parseLineItems(confirmed.get('line_items')),
    readLines: parseLineItems(readLineField?.rawValue),
    source: readLineField?.sourceText ?? null,
    period: own ? { start: own.periodStart, end: own.periodEnd } : period,
    documentTier,
  })
  if (lines.problems.length > 0) {
    return err(lines.problems.map(p => p.why).join(' '), 'FIELD_VALIDATION_ERROR', 400)
  }
  if (facts.length === 0 && lines.groups.length === 0) {
    return err('There is nothing to organise: fill in at least one value.', 'NOTHING_TO_ORGANISE', 400)
  }

  try {
    const { eventId } = await runSerializable(tx =>
      writeOrganisation(tx, {
        documentId,
        entityId,
        userId: session.user!.id!,
        identity,
        facts,
        period,
        lines: lines.groups,
      }),
    )
    return ok({ eventId, facts: facts.length })
  } catch (e) {
    if (e instanceof AlreadyOrganised)
      return err('This document is already organised.', 'ALREADY_ORGANISED', 409)
    if (e instanceof NotOrganisable) return err('Only a saved document can be organised.', 'NOT_SAVED', 409)
    if (e instanceof TypedRecordError) return err(e.message, 'FIELD_VALIDATION_ERROR', 400)
    throw e
  }
}
