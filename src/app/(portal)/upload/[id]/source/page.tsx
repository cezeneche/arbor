// Where a value was read (refocus 4F.4): the page, with the words boxed, or the
// line; for a value read before places were kept, the text it was read from.
import { notFound } from 'next/navigation'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { spacing, textStyles } from '@/lib/design-system'
import { BackLink } from '@/components/BackLink'
import { SourceView, type FileKind, type StoredPlace } from '@/components/SourceView'
import { placeByReadingAgain, type SourcePlace } from '@/lib/extraction/source-place'
import { fetchDocumentAsBase64 } from '@/lib/storage-retrieval'

const kindOf = (fileType: string): FileKind =>
  fileType === 'application/pdf'
    ? 'pdf'
    : fileType === 'image/jpeg' || fileType === 'image/png'
      ? 'picture'
      : 'other'

export default async function SourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params
  const sp = await searchParams
  // A stored record (from the records page) or a field still in review.
  const record = sp.record
    ? await prisma.dataRecord.findFirst({
        where: { id: sp.record, entityId, documentId: id },
        select: { fieldName: true, sourceText: true, event: { select: { sourceRef: true } } },
      })
    : null
  const field = record?.fieldName ?? sp.field ?? ''

  const document = await prisma.document.findFirst({
    where: { id, entityId },
    select: {
      id: true,
      fileName: true,
      fileType: true,
      blobUrl: true,
      // The reading the document was saved from: the newest one.
      extractionJobs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: {
          rawOutput: true,
          extractedFields: { where: { fieldName: field }, select: { sourceText: true } },
        },
      },
    },
  })
  if (!document) notFound()

  const job = document.extractionJobs[0]
  // A sheet row or cell, or a line of a table, keeps its own place on its
  // event (refocus 4B, 4E.1); a document's own values are placed by its reading.
  const own = record?.event?.sourceRef as {
    sheet?: string
    cell?: string
    row?: number | string
    line?: number
  } | null
  const kept: StoredPlace | null = own?.sheet
    ? {
        kind: 'sheet',
        sheet: own.sheet,
        cell: own.cell ?? null,
        row: typeof own.row === 'number' ? own.row : null,
      }
    : own?.line !== undefined
      ? { kind: 'table', line: own.line, row: typeof own.row === 'string' ? own.row : null }
      : null
  const place: StoredPlace | null =
    kept ?? ((job?.rawOutput as { places?: Record<string, SourcePlace> } | null)?.places ?? {})[field] ?? null
  const sourceText = (record ? record.sourceText : job?.extractedFields[0]?.sourceText)?.trim() || null
  // Saved before places were kept: found by reading the file's text again.
  // Pictures are not read again, so their values keep only their text.
  let found: StoredPlace | null = place
  if (!found && sourceText && kindOf(document.fileType) !== 'picture') {
    try {
      const file = await fetchDocumentAsBase64(document.blobUrl)
      found = await placeByReadingAgain(file.base64, file.mediaType, sourceText)
    } catch {
      found = null
    }
  }

  return (
    <div>
      <BackLink current="Where this was read" />
      <div style={{ marginBottom: spacing[4] }}>
        <h1 style={textStyles.pageTitle}>Where this was read</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          {document.fileName} · {field.replace(/_/g, ' ')}
        </p>
      </div>
      <SourceView
        documentId={document.id}
        fileKind={kindOf(document.fileType)}
        place={found}
        sourceText={sourceText}
      />
    </div>
  )
}
