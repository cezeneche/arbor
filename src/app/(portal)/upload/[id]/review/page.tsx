import { notFound, redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { BackLink } from '@/components/BackLink'
import { ExtractionReview } from '@/components/ExtractionReview'
import { ExtractionPoller } from '@/components/ExtractionPoller'
import { DOMAIN_BY_DOCUMENT_TYPE } from '@/lib/constants'
import { truncationNotice } from '@/lib/review/truncation-notice'
import { isRecordProducingField } from '@/lib/review/confirm-split'
import { SheetReview } from '@/components/SheetReview'
import { TypeQuestion } from '@/components/TypeQuestion'
import { ReadAgain } from '@/components/ReadAgain'
import { SeveralDocuments } from '@/components/SeveralDocuments'
import { severalUnanswered } from '@/lib/extraction/several-documents'
import { readByOlderReader } from '@/lib/extraction/extractor-version'
import type { SheetSummary } from '@/lib/sheets/read-sheet'
import { mappableFields } from '@/lib/extraction/column-mapping'
import type { DataDomain } from '@prisma/client'

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await requirePageSession()

  const entityId = getSessionUser(session).entityId as string

  const document = await prisma.document.findUnique({
    where: { id },
    include: {
      entity: { select: { legalName: true } },
      extractionJobs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: {
          extractedFields: {
            orderBy: [{ admissibility: 'asc' }, { fieldName: 'asc' }],
          },
        },
      },
    },
  })

  if (!document) notFound()
  if (document.entityId !== entityId) redirect('/dashboard')

  const job = document.extractionJobs[0]

  // The same file was uploaded before (refocus 4E.9): said once, with a way to it.
  const earlier = document.repeatOf
    ? await prisma.document.findFirst({
        where: { id: document.repeatOf, entityId },
        select: { id: true, fileName: true, submittedAt: true },
      })
    : null

  // Read by an earlier reader, and not saved yet (refocus 4E.10): offered first,
  // since anything else on the page comes from that older reading.
  const olderReading =
    (document.status === 'REVIEW_REQUIRED' || document.status === 'REJECTED') &&
    (job?.status === 'COMPLETE' || job?.status === 'FAILED') &&
    readByOlderReader(job.extractorVersion)
  // An earlier reading this one replaced: who set it aside, and when.
  const setAside = job
    ? await prisma.extractionJob.findFirst({
        where: {
          documentId: document.id,
          id: { not: job.id },
          startedAt: { lte: job.startedAt ?? undefined },
        },
        orderBy: { startedAt: 'desc' },
        select: { rawOutput: true },
      })
    : null
  const readAgainBy = (setAside?.rawOutput as { setAside?: { by?: string; at?: string } } | null)?.setAside
  const readAgainName = readAgainBy?.by
    ? (
        await prisma.user.findFirst({
          where: { id: readAgainBy.by, entityId },
          select: { name: true },
        })
      )?.name
    : null

  // What the document says that does not add up (refocus 4F.1): flags, never figures.
  const insideChecks =
    job?.status === 'COMPLETE'
      ? ((job.rawOutput as { checks?: { message?: unknown }[] } | null)?.checks ?? [])
          .map(c => c?.message)
          .filter((m): m is string => typeof m === 'string')
      : []

  // Several documents in one file, not yet answered (refocus 4E.11).
  const several = job?.status === 'COMPLETE' ? severalUnanswered(job.rawOutput) : null

  // The one question when it reads as another kind than chosen (refocus 4E.6).
  const typeCheck = (
    job?.rawOutput as { typeCheck?: { question?: string; suggested?: string | null } | null } | null
  )?.typeCheck

  // A spreadsheet or CSV file (refocus 4B.6): its own review, by columns and rows.
  const sheets =
    job?.status === 'COMPLETE'
      ? ((job.rawOutput as { sheets?: SheetSummary[] } | null)?.sheets ?? null)
      : null
  const savedRows = sheets
    ? await prisma.event.count({
        where: { documentId: document.id, isActive: true, kind: 'SPREADSHEET_ROW' },
      })
    : 0

  // Saved before typed records (refocus 4C.7): its references, dates and names
  // can still be checked and saved beside its figures.
  const needsOrganising =
    document.status === 'ACCEPTED' &&
    !document.autoAcceptedAt &&
    (job?.extractedFields ?? []).some(
      f => !isRecordProducingField(f.fieldName) && (f.rawValue ?? '').trim() !== '',
    ) &&
    (await prisma.event.count({ where: { documentId: document.id, isActive: true } })) === 0

  // Cross-validation: look up existing records for the same domain+period
  // to surface conflicts before the user confirms (PRD §12.3).
  const domain = DOMAIN_BY_DOCUMENT_TYPE[document.documentType] ?? 'COMPLIANCE'
  const fields = job?.extractedFields ?? []
  const periodStartRaw = fields.find(
    f => f.fieldName === 'period_start' || f.fieldName === 'production_period_start',
  )?.rawValue
  const periodEndRaw = fields.find(
    f => f.fieldName === 'period_end' || f.fieldName === 'production_period_end',
  )?.rawValue

  type ConflictRecord = {
    fieldName: string
    value: number
    unit: string
    trustTier: string
    periodStart: Date
    periodEnd: Date
  }
  let existingConflicts: ConflictRecord[] = []
  if (periodStartRaw && periodEndRaw) {
    try {
      const ps = new Date(periodStartRaw)
      const pe = new Date(periodEndRaw)
      if (!isNaN(ps.getTime()) && !isNaN(pe.getTime())) {
        existingConflicts = await prisma.dataRecord.findMany({
          where: {
            entityId,
            domain: domain as DataDomain,
            isActive: true,
            documentId: { not: document.id },
            periodStart: { lte: pe },
            periodEnd: { gte: ps },
          },
          select: {
            fieldName: true,
            value: true,
            unit: true,
            trustTier: true,
            periodStart: true,
            periodEnd: true,
          },
          orderBy: { fieldName: 'asc' },
        })
      }
    } catch {
      /* date parse failure  -  skip */
    }
  }

  const serialisedConflicts = existingConflicts.map(c => ({
    ...c,
    periodStart: c.periodStart.toISOString(),
    periodEnd: c.periodEnd.toISOString(),
  }))

  // surface multilingual + degraded-document warnings before the field list.
  const detectedLanguage = job?.detectedLanguage ?? null
  const showLanguageBanner = !!detectedLanguage && detectedLanguage !== 'en' && detectedLanguage !== 'unknown'
  const qualityScore = job?.imageQualityScore ?? null
  const showQualityBanner = typeof qualityScore === 'number' && qualityScore < 4
  const qualityLabel =
    qualityScore === null ? '' : qualityScore < 2 ? 'Poor' : qualityScore < 4 ? 'Fair' : 'Good'
  const qualityIssues = Array.isArray(job?.imageQualityIssues)
    ? (job?.imageQualityIssues as string[]).join(', ').replace(/_/g, ' ')
    : ''
  const truncation = truncationNotice(job ?? null)
  const nothingRead =
    job?.status === 'COMPLETE' && fields.length > 0 && fields.every(f => !(f.rawValue ?? '').trim())

  return (
    <div>
      <BackLink current="Review extraction" />
      <div style={{ marginBottom: spacing[5] }}>
        <h1 style={textStyles.pageTitle}>Review extraction</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          {document.fileName} · {document.documentType.replace(/_/g, ' ')}
        </p>
      </div>

      {earlier && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          This is the same file as{' '}
          <a
            href={`/upload/${earlier.id}/review`}
            style={{ color: colours.navy, fontWeight: typography.weights.medium }}
          >
            {earlier.fileName}
          </a>
          , uploaded on{' '}
          {earlier.submittedAt.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          })}
          . Confirming it again keeps its figures twice.
        </div>
      )}

      {insideChecks.length > 0 && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          <p style={{ margin: `0 0 ${spacing[1]}`, fontWeight: typography.weights.medium }}>
            Some of this document does not add up. Check it before saving:
          </p>
          <ul style={{ margin: 0, paddingLeft: spacing[3] }}>
            {insideChecks.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {truncation && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          Part of this document has not been read:{' '}
          <strong style={{ fontWeight: typography.weights.medium }}>{truncation.reason}</strong> Anything you
          confirm below covers only the part that was read.
        </div>
      )}

      {nothingRead && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          Arbor could not find these figures in this file. Type them in below from the document. Figures you
          type in are saved as Declared. A clearer copy, such as the PDF your supplier sent, can be read for
          you instead.
        </div>
      )}

      {showLanguageBanner && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          This document appears to be in{' '}
          <strong style={{ fontWeight: typography.weights.medium }}>{detectedLanguage}</strong>. Values are
          shown as written in it. Check numbers and units carefully.
        </div>
      )}

      {showQualityBanner && (
        <div
          style={{
            backgroundColor: colours.amberBg,
            border: `1px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[2],
            marginBottom: spacing[3],
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.amber,
          }}
        >
          This image was flagged as{' '}
          <strong style={{ fontWeight: typography.weights.medium }}>{qualityLabel}</strong> quality
          {qualityIssues ? ` (${qualityIssues})` : ''}. Some values may have been misread. Check them before
          confirming.
        </div>
      )}

      {olderReading && <ReadAgain documentId={document.id} />}

      {!olderReading && document.status === 'REVIEW_REQUIRED' && several && (
        <SeveralDocuments documentId={document.id} parts={several.parts} />
      )}

      {readAgainBy?.at && (
        <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[3]}` }}>
          Read again on{' '}
          {new Date(readAgainBy.at).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          })}
          {readAgainName ? ` at ${readAgainName}'s request` : ''}. The earlier reading is kept.
        </p>
      )}

      {!olderReading &&
        typeCheck?.question &&
        job?.status === 'COMPLETE' &&
        !['ACCEPTED', 'WITHDRAWN', 'PENDING', 'EXTRACTING'].includes(document.status) && (
          <TypeQuestion
            documentId={document.id}
            chosen={document.documentType}
            question={typeCheck.question}
            suggested={typeCheck.suggested ?? null}
          />
        )}

      {job?.status === 'QUEUED' ||
      job?.status === 'RUNNING' ||
      !job ||
      // Being read again as another kind (refocus 4E.7).
      document.status === 'PENDING' ||
      document.status === 'EXTRACTING' ? (
        <ExtractionPoller documentId={document.id} />
      ) : (
        <div
          style={{
            backgroundColor: colours.surface,
            border: `1px solid ${colours.border}`,
            borderRadius: '8px',
            padding: spacing[4],
          }}
        >
          {sheets ? (
            <SheetReview
              document={{ id: document.id, fileName: document.fileName, status: document.status }}
              sheets={sheets}
              fields={mappableFields(document.documentType)}
              savedRows={savedRows}
            />
          ) : (
            <ExtractionReview
              entityName={document.entity.legalName}
              needsOrganising={needsOrganising}
              document={{
                id: document.id,
                fileName: document.fileName,
                documentType: document.documentType,
                status: document.status,
                autoAccepted: document.autoAcceptedAt !== null,
                extractionJobs: document.extractionJobs.map(j => ({
                  id: j.id,
                  status: j.status,
                  errorMessage: j.errorMessage,
                  extractedFields: j.extractedFields.map(f => ({
                    id: f.id,
                    fieldName: f.fieldName,
                    admissibility: f.admissibility,
                    rawValue: f.rawValue,
                    rawUnit: f.rawUnit,
                    sourceText: f.sourceText,
                    confidenceScore: f.confidenceScore,
                    flagged: f.flagged,
                    flagReason: f.flagReason,
                  })),
                })),
              }}
              existingConflicts={serialisedConflicts}
            />
          )}
        </div>
      )}
    </div>
  )
}
