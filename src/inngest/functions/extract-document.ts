import { inngest } from '@/inngest/client'
import { prisma } from '@/lib/prisma'
import { extractDocumentWithConsistency, detectLanguage, assessImageQuality } from '@/lib/extraction/engine'
import { evaluateAdmissibility } from '@/lib/extraction/admissibility'
import { fetchDocumentAsBase64 } from '@/lib/storage-retrieval'
import { sendNotification } from '@/lib/notifications'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'
import { MIN_EXTRACTABLE_QUALITY } from '@/lib/extraction/types'
import type { ExtractedFieldResult, ExtractionResult, QualityAssessmentResult } from '@/lib/extraction/types'
import { flagAmbiguousNumbers } from '@/lib/extraction/ambiguous-numbers'
import { EXTRACTOR_VERSION, LABEL_READER_VERSION } from '@/lib/extraction/extractor-version'
import { fetchCorrectionExemplars, exemplarsEnabled } from '@/lib/extraction/fetch-exemplars'
import { extractDocumentText } from '@/lib/extraction/document-text'
import {
  readDocument,
  toDocumentText,
  UNREADABLE_MESSAGE,
  unreadableNote,
  attachmentsNote,
  type DocumentReading,
} from '@/lib/extraction/read-text'
import { readAnyLabels, readByLabels } from '@/lib/extraction/label-reader'
import { markPictureFields } from '@/lib/extraction/picture-fields'
import { recogniseType, typeQuestion } from '@/lib/extraction/document-type'
import { documentsInFile } from '@/lib/extraction/several-documents'
import { placesOf } from '@/lib/extraction/source-place'
import { dispatchWebhook, type WebhookEvent } from '@/lib/webhooks/dispatch'
import { readGoodsTable } from '@/lib/extraction/line-item-reader'
import { lineText } from '@/lib/extraction/page-lines'
import { checkMeterRows, checkTable } from '@/lib/validation/inside-document'
import { readEmissionsStatement } from '@/lib/extraction/emissions-statement'
import { detectTextLanguage } from '@/lib/extraction/detect-language'
import { isGenericExtraction } from '@/lib/extraction/generic'
import { aiEnabled } from '@/lib/ai/switch'
import { cbamSwitchedOn, isCbamRelevant } from '@/lib/nucleos/cbam-relevance'
import {
  goodsLineSkeleton,
  readGoodsLines,
  GOODS_LINE_READER_VERSION,
} from '@/lib/extraction/goods-line-reader'
import { extractCbamFields } from '@/lib/nucleos/extraction-client'
import { toExtractedFieldRows } from '@/lib/nucleos/field-mapper'
import { extractionJurisdiction, resolveJurisdiction } from '@/lib/nucleos/jurisdiction'
import { logError } from '@/lib/log'
import { readSheets, tableKindOfFile } from '@/lib/sheets/read-sheet'
import { applyRemembered, type RememberedColumn } from '@/lib/sheets/remembered'
import type { DocumentType, Prisma } from '@prisma/client'

// What kind of document this reads as, beside what the person chose (refocus
// 4E.6): the one question for review when they disagree, or none.
// Checks inside the document (refocus 4F.1): flags for review, never figures.
function checksOf(reading: DocumentReading) {
  const lines = reading.pages.flatMap(p => p.lines)
  const table = readGoodsTable(lines)
  const flags = [...(table ? checkTable(table) : []), ...checkMeterRows(lines.map(lineText))]
  return flags.length ? { checks: flags } : {}
}

// Where each value was read, to show it in place (refocus 4F.4).
function placesFor(
  reading: DocumentReading,
  fields: readonly { fieldName: string; sourceText?: string | null }[],
) {
  const places = placesOf(reading, fields)
  return Object.keys(places).length ? { places } : {}
}

// Several documents in one file (refocus 4E.11): kept only when there are.
function severalOf(reading: DocumentReading) {
  const found = documentsInFile(toDocumentText(reading).pages.map(p => p.text))
  return found.count > 1 ? { severalDocuments: found } : {}
}

function typeCheckOf(documentType: string, reading: DocumentReading) {
  if (reading.unreadable) return null
  const recognised = recogniseType(toDocumentText(reading).text)
  return { recognised: recognised.type, sure: recognised.sure, ...typeQuestion(documentType, recognised) }
}

// A document read by its labels. One with no readable text is not a failure: its
// fields come back empty, and the person fills in what they can.
function readingResult(documentType: string, reading: DocumentReading, language: string): ExtractionResult {
  const generic = isGenericExtraction(documentType)
  return {
    success: true,
    // Every value from a picture is flagged to be checked against it (refocus 4D.5).
    fields: markPictureFields(
      generic ? readAnyLabels(reading.pages) : readByLabels(documentType, reading.pages),
      reading,
    ),
    documentTypeConfirmed: documentType,
    extractionNotes: reading.unreadable ? UNREADABLE_MESSAGE[reading.unreadable] : '',
    rawResponse: '',
    languageNote:
      language !== 'en' && language !== 'unknown'
        ? `This document appears to be in ${language}. Values have been read as written — check numeric fields and units carefully.`
        : null,
    documentClass: null,
  }
}

export const extractDocumentFunction = inngest.createFunction(
  {
    id: 'extract-document',
    retries: 2,
    concurrency: { limit: 5 },
    triggers: [{ event: 'document/uploaded' }],
    // Every retry exhausted means nothing else will move this job. Without this
    // the job stays RUNNING and the document stays EXTRACTING for ever — the user
    // watches "Reading your document…" on something that stopped hours ago.
    onFailure: async ({ event, error }) => {
      const { documentId } = (event.data?.event?.data ?? {}) as { documentId?: string }
      if (!documentId) return
      // The cause goes to the ops alerts (report-failures). What the person needs
      // is that their document is not at fault.
      const message =
        'Arbor could not read this document. Nothing is wrong with the file; please upload it again later.'
      logError('extract-document: gave up', error, { documentId })
      await prisma.extractionJob.updateMany({
        where: { documentId, status: 'RUNNING' },
        data: { status: 'FAILED', completedAt: new Date(), errorMessage: message },
      })
      await prisma.document.updateMany({
        where: { id: documentId, status: 'EXTRACTING' },
        data: { status: 'REVIEW_REQUIRED' },
      })
      const { entityId, documentType } = (event.data?.event?.data ?? {}) as {
        entityId?: string
        documentType?: string
      }
      if (entityId) {
        await dispatchWebhook(entityId, 'document.failed', { documentId, documentType, reason: 'gave_up' })
      }
    },
  },
  async ({ event, step }) => {
    const { documentId, entityId, entityName, reportingPeriodEnd } = event.data as {
      documentId: string
      entityId: string
      entityName: string
      documentType: string
      reportingPeriodEnd?: string
    }

    // Webhooks for the document's journey (refocus 4G.3): only to this
    // organisation's own subscriptions, and only ids, kinds and counts, never
    // the values read.
    const tell = (events: WebhookEvent[], data: Record<string, unknown> = {}) =>
      step.run(`webhook-${events.join('+')}`, () =>
        Promise.all(
          events.map(e => dispatchWebhook(entityId, e, { documentId, documentType: currentType(), ...data })),
        ),
      )

    const job = await step.run('create-extraction-job', async () => {
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'EXTRACTING' },
      })
      return prisma.extractionJob.create({
        data: { documentId, status: 'RUNNING', startedAt: new Date() },
      })
    })

    // "Let Arbor decide" (refocus 4E.8) arrives as OTHER: the kind is recognised
    // from what the document says, and used when sure.
    let documentType = (event.data as { documentType: string }).documentType
    const currentType = () => documentType
    const chosenNothing = documentType === 'OTHER'
    const decide = async (text: string) => {
      if (!chosenNothing) return
      const r = recogniseType(text)
      if (!r.sure || !r.type) return
      const type = r.type
      await step.run('use-recognised-type', () =>
        prisma.document.update({ where: { id: documentId }, data: { documentType: type as DocumentType } }),
      )
      documentType = type
    }

    const { base64, mediaType } = await step.run('fetch-document', async () => {
      const doc = await prisma.document.findUniqueOrThrow({ where: { id: documentId } })
      return fetchDocumentAsBase64(doc.blobUrl)
    })

    // Spreadsheets and CSV (refocus 4B.6): read cell by cell, never by a model.
    // The layout and the suggested columns are kept on the job; the person
    // confirms the columns and checks the rows on review before anything is saved.
    const tableKind = tableKindOfFile(mediaType, new Uint8Array(Buffer.from(base64, 'base64')))
    if (tableKind) {
      if (chosenNothing) {
        const first = readSheets(new Uint8Array(Buffer.from(base64, 'base64')), tableKind, 'OTHER')
        if (!('unreadable' in first)) {
          await decide(first.sheets.flatMap(s => s.columns.flatMap(c => [c.header, ...c.sample])).join('\n'))
        }
      }
      const sheetRead = await step.run('read-sheet', async () => {
        const first = readSheets(new Uint8Array(Buffer.from(base64, 'base64')), tableKind, documentType)
        // A layout this organisation has confirmed before is read with its
        // columns, with nothing to match (4B.5). A different layout is not.
        const read =
          'unreadable' in first
            ? first
            : {
                ...first,
                sheets: await Promise.all(
                  first.sheets.map(async sheet => {
                    const known = await prisma.layoutMapping.findFirst({
                      where: {
                        ownerEntityId: entityId,
                        documentType: documentType as DocumentType,
                        layoutKey: sheet.layoutKey,
                        isActive: true,
                      },
                      orderBy: { confirmedAt: 'desc' },
                      select: { columns: true },
                    })
                    return applyRemembered(
                      sheet,
                      documentType,
                      (known?.columns as unknown as RememberedColumn[] | undefined) ?? null,
                    )
                  }),
                ),
              }
        await prisma.extractionJob.update({
          where: { id: job.id },
          data:
            'unreadable' in read
              ? {
                  status: 'FAILED',
                  completedAt: new Date(),
                  extractorVersion: LABEL_READER_VERSION,
                  errorMessage: read.unreadable,
                }
              : {
                  status: 'COMPLETE',
                  completedAt: new Date(),
                  extractorVersion: LABEL_READER_VERSION,
                  rawOutput: {
                    ...read,
                    // Not chosen and not recognised for sure: asked on review (4E.8).
                    ...(documentType === 'OTHER'
                      ? { typeCheck: typeQuestion('OTHER', { type: null, sure: false }) }
                      : {}),
                  } as unknown as Prisma.InputJsonValue,
                },
        })
        await prisma.document.update({ where: { id: documentId }, data: { status: 'REVIEW_REQUIRED' } })
        return !('unreadable' in read)
      })
      await tell(
        sheetRead ? ['document.read', 'document.needs_review'] : ['document.failed', 'document.needs_review'],
      )
      return { documentId, sheet: true }
    }

    // With AI off, everything below works from the text the file already carries.
    // Word, text and email are read as text whatever the AI setting; the model
    // path takes only PDFs and pictures (refocus 4B.10, 4B.11).
    const visual = mediaType === 'application/pdf' || mediaType.startsWith('image/')
    const reading =
      aiEnabled() && visual ? null : await step.run('read-text', async () => readDocument(base64, mediaType))
    if (reading && !reading.unreadable) await decide(toDocumentText(reading).text)
    // Every model call below is reached only when there is no text reading, which
    // is only for a PDF or a picture.
    const modelMediaType = mediaType as 'application/pdf' | 'image/jpeg' | 'image/png'

    const detectedLanguage = await step.run('detect-language', async () => {
      if (reading) return detectTextLanguage(toDocumentText(reading).text)
      return (await detectLanguage(base64, modelMediaType)).language
    })

    // Judging a picture takes a model, so without one its quality is not known.
    const quality: { quality: number | null; issues: QualityAssessmentResult['issues'] } = reading
      ? { quality: null, issues: [] }
      : await step.run('assess-image-quality', async () => assessImageQuality(base64, modelMediaType))

    // Below the floor, do not attempt extraction — ask the user to re-upload.
    if (quality.quality !== null && quality.quality < MIN_EXTRACTABLE_QUALITY) {
      await step.run('reject-low-quality', async () => {
        await prisma.extractionJob.update({
          where: { id: job.id },
          data: {
            status: 'FAILED',
            completedAt: new Date(),
            detectedLanguage,
            imageQualityScore: quality.quality,
            imageQualityIssues: quality.issues as unknown as Prisma.InputJsonValue,
            errorMessage:
              'Image quality too low for reliable extraction. Upload a clearer version of this document.',
          },
        })
        await prisma.document.update({ where: { id: documentId }, data: { status: 'REVIEW_REQUIRED' } })
      })
      await tell(['document.failed', 'document.needs_review'], { reason: 'low_quality' })
      return { success: false, reason: 'low_quality', quality: quality.quality }
    }

    // With CBAM switched off (refocus 2.2, 2.3), Arbor reads these documents
    // itself, from their own text, in the same goods-line names Nucleos uses, so
    // review, confirm and the tier policy are unchanged. Nothing reaches Nucleos.
    if (isCbamRelevant(documentType) && !cbamSwitchedOn()) {
      const text =
        reading ?? (await step.run('read-text-for-goods', async () => readDocument(base64, mediaType)))
      await step.run('store-goods-lines', async () => {
        // Unreadable is not a dead end (refocus 4A.5): empty fields to type into.
        // A scanned declaration or invoice is read the same way, its values from
        // the picture flagged with any thousand-fold slip named (4D.7).
        const fields = text.unreadable
          ? goodsLineSkeleton(documentType)
          : markPictureFields(
              [
                ...readGoodsLines(documentType, text.pages),
                // A supplier's emissions statement: its declared emissions, as printed (4E.2).
                ...readEmissionsStatement(documentType, text.pages),
              ].filter((f, i, all) => all.findIndex(g => g.fieldName === f.fieldName) === i),
              text,
            )
        await prisma.extractionJob.update({
          where: { id: job.id },
          data: {
            status: 'COMPLETE',
            completedAt: new Date(),
            detectedLanguage,
            documentClass: documentType === 'CUSTOMS_DECLARATION' ? 'customs_declaration' : 'invoice',
            extractorVersion: `${LABEL_READER_VERSION}+${GOODS_LINE_READER_VERSION}`,
            // On a completed job this is a note for the review screen, not a failure.
            errorMessage: text.unreadable ? unreadableNote(text.unreadable) : null,
            truncated: Boolean(text.partlyRead),
            truncationReason: text.partlyRead ?? null,
            rawOutput: {
              reader: GOODS_LINE_READER_VERSION,
              fields,
              typeCheck: typeCheckOf(documentType, text),
              ...severalOf(text),
              ...checksOf(text),
              ...placesFor(text, fields),
            } as unknown as Prisma.InputJsonValue,
            extractedFields: {
              create: fields.map(f => ({
                fieldName: f.fieldName,
                admissibility: 'OPTIONAL' as const,
                rawValue: f.rawValue,
                rawUnit: f.rawUnit,
                sourceText: f.sourceText,
                confidenceScore: f.confidenceScore,
                flagged: f.flagged,
                flagReason: f.flagReason,
              })),
            },
          },
        })
        await prisma.document.update({ where: { id: documentId }, data: { status: 'REVIEW_REQUIRED' } })
      })
      await tell(['document.read', 'document.needs_review'])
      return { success: true, route: 'arbor-goods-lines', truncated: Boolean(text.partlyRead) }
    }

    // CBAM documents are structured by Nucleos, which owns that domain logic.
    // Arbor transcribes the document and sends text; no bytes cross the boundary.
    //
    // Fails closed. Unlike the brain, Nucleos is not an enhancement — it is the
    // only thing that turns a CBAM document into CBAM structure. Degrading here
    // would land the document in Review looking like a clean read of a document
    // with no CBAM data in it, and the reviewer would confirm that emptiness.
    if (isCbamRelevant(documentType)) {
      // Nucleos takes text. With none there is nothing to structure, and an empty
      // extraction would look like a document with nothing in it.
      if (reading?.unreadable) {
        const { unreadable } = reading
        await step.run('mark-unreadable', async () => {
          await prisma.extractionJob.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              completedAt: new Date(),
              extractorVersion: LABEL_READER_VERSION,
              errorMessage: UNREADABLE_MESSAGE[unreadable],
            },
          })
          await prisma.document.update({ where: { id: documentId }, data: { status: 'REVIEW_REQUIRED' } })
        })
        await tell(['document.failed', 'document.needs_review'], { reason: 'unreadable' })
        return { success: false, reason: 'unreadable' }
      }

      const documentText = await step.run('transcribe-document', async () => {
        return reading ? toDocumentText(reading) : extractDocumentText(base64, modelMediaType)
      })

      // The regime the entity actually files under, not a constant. UK and EU
      // count different emissions and produce different returns, so extracting
      // every document under EU rules — which is what a hardcoded 'EU' did —
      // was wrong for every UK importer in a UK-first product.
      const jurisdiction = await step.run('resolve-jurisdiction', async () => {
        const entity = await prisma.entity.findUnique({
          where: { id: entityId },
          select: { cbamJurisdiction: true },
        })
        return extractionJurisdiction(resolveJurisdiction(entity?.cbamJurisdiction))
      })

      const cbam = await step.run('extract-cbam-fields', async () => {
        return extractCbamFields({
          document_id: documentId,
          document_type: documentType,
          entity_id: entityId,
          text: documentText.text,
          pages: documentText.pages,
          reporting_period_end: reportingPeriodEnd ?? null,
          reporting_year: reportingPeriodEnd ? new Date(reportingPeriodEnd).getUTCFullYear() : null,
          jurisdiction,
          ocr_quality: {
            truncated: documentText.truncated,
            truncation_reason: documentText.truncationReason,
            mean_confidence: documentText.meanConfidence,
            engine: documentText.engine,
          },
        })
      })

      await step.run('store-cbam-fields', async () => {
        await prisma.extractionJob.update({
          where: { id: job.id },
          data: {
            status: 'COMPLETE',
            completedAt: new Date(),
            detectedLanguage,
            imageQualityScore: quality.quality,
            imageQualityIssues: quality.issues as unknown as Prisma.InputJsonValue,
            documentClass: cbam.document_class ?? null,
            extractorVersion: `${reading ? LABEL_READER_VERSION : EXTRACTOR_VERSION}+nucleos:${cbam.engine.engine_version}`,
            truncated: documentText.truncated,
            truncationReason: documentText.truncationReason,
            rawOutput: cbam as unknown as Prisma.InputJsonValue,
            extractedFields: { create: toExtractedFieldRows(cbam) },
          },
        })
        await prisma.document.update({
          where: { id: documentId },
          data: { status: 'REVIEW_REQUIRED' },
        })
      })

      await tell(['document.read', 'document.needs_review'])
      return { success: true, route: 'nucleos', truncated: documentText.truncated }
    }

    // Relearning (opt-in via EXTRACTION_EXEMPLARS): fold this tenant's own past
    // review-correction hints for this document type into the extraction prompt so
    // error-prone fields are read with extra care. Off by default → no step, no
    // prompt change. Within-tenant only and fail-soft — never blocks extraction.
    const correctionHints =
      !reading && exemplarsEnabled()
        ? await step.run('fetch-correction-exemplars', async () =>
            fetchCorrectionExemplars(entityId, documentType),
          )
        : []

    const extractionResult = await step.run('run-extraction', async (): Promise<ExtractionResult> => {
      if (reading) return readingResult(documentType, reading, detectedLanguage)
      return extractDocumentWithConsistency({
        documentBase64: base64,
        mediaType: modelMediaType,
        documentType,
        entityName,
        detectedLanguage,
        correctionHints,
      })
    })

    if (!extractionResult.success) {
      await step.run('mark-failed', async () => {
        await prisma.extractionJob.update({
          where: { id: job.id },
          data: {
            status: 'FAILED',
            completedAt: new Date(),
            errorMessage: extractionResult.extractionNotes,
            detectedLanguage,
            imageQualityScore: quality.quality,
            extractorVersion: EXTRACTOR_VERSION,
            // Persist the raw model response on failure too — without it, a parse
            // failure leaves nothing to diagnose.
            rawOutput: extractionResult as unknown as Prisma.InputJsonValue,
          },
        })
        await prisma.document.update({ where: { id: documentId }, data: { status: 'REJECTED' } })
      })
      await tell(['document.failed'], { reason: 'not_read' })
      return { success: false }
    }

    const fields = flagAmbiguousNumbers(extractionResult.fields, detectedLanguage)
    const admissibility = evaluateAdmissibility(
      documentType,
      fields,
      entityName,
      reportingPeriodEnd ? new Date(reportingPeriodEnd) : undefined,
      { detectedLanguage, imageQualityScore: quality.quality },
    )

    await step.run('store-extracted-fields', async () => {
      const defs = DOCUMENT_FIELD_DEFINITIONS[documentType] ?? []
      await prisma.extractionJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETE',
          completedAt: new Date(),
          detectedLanguage,
          imageQualityScore: quality.quality,
          imageQualityIssues: quality.issues as unknown as Prisma.InputJsonValue,
          documentClass: extractionResult.documentClass ?? null,
          extractorVersion: reading ? LABEL_READER_VERSION : EXTRACTOR_VERSION,
          // On a completed job this is a note for the review screen (refocus 4A.5).
          errorMessage: reading?.unreadable
            ? unreadableNote(reading.unreadable)
            : reading?.attachments?.length
              ? attachmentsNote(reading.attachments)
              : null,
          truncated: Boolean(reading?.partlyRead),
          truncationReason: reading?.partlyRead ?? null,
          rawOutput: {
            ...extractionResult,
            ...(reading
              ? {
                  typeCheck: typeCheckOf(documentType, reading),
                  ...severalOf(reading),
                  ...checksOf(reading),
                  ...placesFor(reading, fields),
                }
              : {}),
          } as unknown as Prisma.InputJsonValue,
          extractedFields: {
            create: fields.map((f: ExtractedFieldResult) => {
              const def = defs.find(d => d.name === f.fieldName)
              return {
                fieldName: f.fieldName,
                admissibility:
                  def?.admissibility === 'compulsory'
                    ? 'COMPULSORY'
                    : def?.admissibility === 'conditional'
                      ? 'CONDITIONAL'
                      : 'OPTIONAL',
                rawValue: f.rawValue,
                rawUnit: f.rawUnit,
                sourceText: f.sourceText,
                confidenceScore: f.confidenceScore,
                flagged: f.flagged,
                flagReason: f.flagReason,
              }
            }),
          },
        },
      })
      await prisma.document.update({
        where: { id: documentId },
        data: { status: 'REVIEW_REQUIRED' },
      })
    })

    // Nothing is saved as a record here. A person checks every document first
    // (PRD section 13: no record is written until it has been reviewed).

    await step.run('send-notification', async () => {
      await sendNotification({
        entityId,
        type: 'EXTRACTION_COMPLETE',
        payload: {
          documentId,
          documentType,
          tier: admissibility.tier,
          flagCount: admissibility.flags.length,
          criticalCount: admissibility.criticalCount,
        },
      })
    })

    await tell(['document.read', 'document.needs_review'], {
      fieldCount: fields.length,
      flagCount: admissibility.flags.length,
      // Nothing could be read (a locked or unreadable file): a person types it in.
      ...(reading?.unreadable ? { unreadable: reading.unreadable } : {}),
    })

    return {
      success: true,
      jobId: job.id,
      tier: admissibility.tier,
    }
  },
)
