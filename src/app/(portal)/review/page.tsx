import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { DOMAIN_BY_DOCUMENT_TYPE, DataDomain } from '@/lib/constants'
import { documentPeriod, missingCbamDocumentDate, summariseReviewQueue } from '@/lib/review/review-policy'
import { recordUnit } from '@/lib/review/record-unit'
import { selectReviewableFields } from '@/lib/review/reviewable-fields'
import { ReviewQueue, type ReviewDoc } from '@/components/ReviewQueue'
import { FlaggedRecords } from '@/components/FlaggedRecords'
import { toFlaggedRecordItems, type FlaggedRecordRow } from '@/lib/review/flagged-records'
import { WaitingList, type WaitingItem } from '@/components/WaitingList'
import { whyWaiting } from '@/lib/review/waiting'

export default async function ReviewPage() {
  const session = await requirePageSession()
  const entityId = getSessionUser(session).entityId as string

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

  // First use (refocus 4H.8): with nothing ever added, say where to start.
  const anyFiles =
    items.length > 0 ||
    waiting.length > 0 ||
    (await prisma.document.count({ where: { entityId }, take: 1 })) > 0
  const totalFields = items.reduce((n, d) => n + d.fields.length, 0)
  const { estimatedMinutes } = summariseReviewQueue(totalFields)

  return (
    <div style={{ width: '100%' }}>
      <h1 style={textStyles.pageTitle}>Review</h1>
      <p
        style={{
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          color: colours.textSecondary,
          margin: `${spacing[1]} 0 ${spacing[4]}`,
          maxWidth: '640px',
        }}
      >
        {items.length === 0
          ? flaggedItems.length === 0 && waiting.length === 0
            ? anyFiles
              ? 'Everything is up to date. Nothing needs checking.'
              : 'Nothing to check yet. Add a file in the Inbox, and anything Arbor needs you to check appears here.'
            : waiting.length > 0
              ? 'No figures to check. Other documents are waiting for you, below.'
              : 'No documents to check. Some saved records need a decision; they are listed below.'
          : `${totalFields} value${totalFields === 1 ? '' : 's'} across ${items.length} document${items.length === 1 ? '' : 's'} to check, about ${estimatedMinutes} minute${estimatedMinutes === 1 ? '' : 's'}.${flaggedTotal > 0 ? ` ${flaggedTotal} we weren't sure about are highlighted.` : ''}`}
      </p>

      <WaitingList items={waiting} />
      <ReviewQueue
        initial={items}
        {...(flaggedItems.length > 0 ? { emptyText: 'No documents to check.' } : {})}
      />
      <FlaggedRecords initial={flaggedItems} />
    </div>
  )
}
