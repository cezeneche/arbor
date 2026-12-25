// Everything waiting for a person in one organisation (refocus 4H.2), loaded
// once for the review list on Documents (4H.10): documents with figures to
// check, documents waiting for another reason, and saved records with an open
// flag. Each document also says whether its figures may repeat ones already
// saved, so duplicates can be shown together (owner, 25 December 2026).
// Read-only.
import { prisma } from '@/lib/prisma'
import { DOMAIN_BY_DOCUMENT_TYPE, DataDomain } from '@/lib/constants'
import { documentPeriod, missingCbamDocumentDate } from '@/lib/review/review-policy'
import { recordUnit } from '@/lib/review/record-unit'
import { selectReviewableFields } from '@/lib/review/reviewable-fields'
import type { ReviewDoc } from '@/components/ReviewQueue'
import { toFlaggedRecordItems, type FlaggedRecordRow } from '@/lib/review/flagged-records'
import type { WaitingItem } from '@/components/WaitingList'
import { whyWaiting } from '@/lib/review/waiting'
import { findDuplicates } from '@/lib/layer2/duplicate-check'
import { MAY_REPEAT, type ReviewEntry } from '@/lib/review/review-filter'

export async function loadReview(entityId: string) {
  // Review is everything waiting on this organisation: documents to check, then
  // saved records with an open flag. Only active records: a replaced record's
  // flags went with it.
  const flagged: FlaggedRecordRow[] = await prisma.validationFlag.findMany({
    where: { resolvedAt: null, dataRecord: { entityId, isActive: true } },
    select: {
      id: true,
      severity: true,
      message: true,
      dueAt: true,
      dataRecord: {
        select: {
          domain: true,
          fieldName: true,
          value: true,
          unit: true,
          originalValue: true,
          originalUnit: true,
          periodStart: true,
          periodEnd: true,
        },
      },
    },
    take: 200,
  })
  const flaggedItems = toFlaggedRecordItems(flagged, new Date())

  const documents = await prisma.document.findMany({
    // Auto-accepted documents too: saved Declared with nobody checking them,
    // and this queue is where the check that makes them Verified happens.
    where: {
      entityId,
      OR: [{ status: 'REVIEW_REQUIRED' }, { status: 'ACCEPTED', autoAcceptedAt: { not: null } }],
    },
    orderBy: { submittedAt: 'desc' },
    select: {
      id: true,
      autoAcceptedAt: true,
      fileName: true,
      documentType: true,
      fileType: true,
      repeatOf: true,
      status: true,
      extractionJobs: {
        orderBy: { completedAt: 'desc' },
        take: 1,
        select: {
          status: true,
          rawOutput: true,
          extractedFields: {
            select: {
              fieldName: true,
              rawValue: true,
              rawUnit: true,
              flagged: true,
              flagReason: true,
              sourceText: true,
              confidenceScore: true,
            },
          },
        },
      },
    },
  })

  let flaggedTotal = 0
  const items: ReviewDoc[] = []
  // Everything else waiting for a person (refocus 4H.2): never left off Review.
  const waiting: WaitingItem[] = []
  const reasonsByDoc = new Map<string, string[]>()
  for (const doc of documents) {
    if (doc.status !== 'REVIEW_REQUIRED') continue
    const job = doc.extractionJobs[0] ?? null
    const reasons = whyWaiting({
      fileType: doc.fileType,
      repeatOf: doc.repeatOf,
      job: job ? { status: job.status, rawOutput: job.rawOutput } : null,
      hasFiguresToCheck: selectReviewableFields(job?.extractedFields ?? []).length > 0,
    })
    // A document in the queue below needs listing here only for a question.
    reasonsByDoc.set(doc.id, reasons)
    if (reasons.length === 1 && reasons[0] === 'Figures to check') continue
    waiting.push({ documentId: doc.id, fileName: doc.fileName, reasons })
  }
  for (const doc of documents) {
    const fields = doc.extractionJobs[0]?.extractedFields ?? []
    const values: Record<string, string | null> = {}
    for (const f of fields) values[f.fieldName] = f.rawValue
    const period = documentPeriod(values, { documentType: doc.documentType })

    // Never a silent skip. A document in REVIEW_REQUIRED that the queue drops is
    // unreachable and un-actionable, while the screen reports nothing to review.
    const numeric = selectReviewableFields(fields)
    if (numeric.length === 0) continue

    flaggedTotal += numeric.filter(f => f.flagged).length

    items.push({
      documentId: doc.id,
      fileName: doc.fileName,
      documentType: doc.documentType,
      domain: (DOMAIN_BY_DOCUMENT_TYPE[doc.documentType] ?? DataDomain.COMPLIANCE) as string,
      periodStart: period?.periodStart.toISOString() ?? null,
      periodEnd: period?.periodEnd.toISOString() ?? null,
      autoAccepted: doc.autoAcceptedAt !== null,
      needsImportDate: missingCbamDocumentDate(doc.documentType, values),
      fields: numeric.map(f => ({
        fieldName: f.fieldName,
        value: f.rawValue ?? '',
        unit: recordUnit(f.fieldName, f.rawUnit, values),
        flagged: f.flagged,
        flagReason: f.flagReason,
        sourceText: f.sourceText,
        confidenceScore: f.confidenceScore,
      })),
    })
  }

  // Figures that may repeat ones already saved: the save's own duplicate check
  // (same field, overlapping period), asked here so the list can say so.
  const fieldNames = [...new Set(items.flatMap(d => d.fields.map(f => f.fieldName)))]
  const priors = fieldNames.length
    ? await prisma.dataRecord.findMany({
        where: { entityId, isActive: true, fieldName: { in: fieldNames } },
        select: {
          id: true,
          fieldName: true,
          domain: true,
          value: true,
          unit: true,
          periodStart: true,
          periodEnd: true,
        },
        take: 5000,
      })
    : []
  for (const d of items) {
    if (!d.periodStart || !d.periodEnd) continue
    const candidates = d.fields.map(f => ({
      fieldName: f.fieldName,
      domain: d.domain,
      periodStart: new Date(d.periodStart!),
      periodEnd: new Date(d.periodEnd!),
    }))
    if (findDuplicates(candidates, priors).length > 0) {
      const reasons = reasonsByDoc.get(d.documentId) ?? []
      reasonsByDoc.set(d.documentId, [MAY_REPEAT, ...reasons])
      const w = waiting.find(x => x.documentId === d.documentId)
      if (w) w.reasons = [MAY_REPEAT, ...w.reasons]
      else waiting.push({ documentId: d.documentId, fileName: d.fileName, reasons: [MAY_REPEAT] })
    }
  }

  const entries: ReviewEntry[] = documents
    .filter(d => d.status === 'REVIEW_REQUIRED' || d.autoAcceptedAt)
    .map(d => ({
      documentId: d.id,
      documentType: d.documentType,
      fileName: d.fileName,
      reasons: reasonsByDoc.get(d.id) ?? ['Figures to check'],
    }))

  // First use (refocus 4H.8): with nothing ever added, say where to start.
  const anyFiles =
    items.length > 0 ||
    waiting.length > 0 ||
    (await prisma.document.count({ where: { entityId }, take: 1 })) > 0
  return { items, waiting, flaggedItems, flaggedTotal, entries, anyFiles }
}
