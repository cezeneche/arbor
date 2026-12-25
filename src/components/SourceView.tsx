'use client'

// A value shown where it was read (refocus 4F.4). A PDF page is drawn here, in
// the browser, with a box over the words; a picture is shown whole, with the
// line it was read from; a text file's line is named. A value read before Arbor
// kept places shows the text it was read from, and says so.

import { useEffect, useState } from 'react'
import { colours, spacing, textStyles } from '@/lib/design-system'
import type { SourcePlace } from '@/lib/extraction/source-place'

export type FileKind = 'pdf' | 'picture' | 'other'

/** A place on a page, or a sheet's cell or row, or a line of a table (refocus 4B, 4E.1). */
export type StoredPlace =
  | SourcePlace
  | { kind: 'sheet'; sheet: string; cell: string | null; row: number | null }
  | { kind: 'table'; line: number; row: string | null }

const quote = (t: string) => `“${t.replace(/\s*\|\s*/g, ' ')}”`

function PdfPage({
  documentId,
  page,
  box,
}: {
  documentId: string
  page: number
  box: [number, number, number, number] | null
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const res = await fetch(`/api/documents/${documentId}/file`)
        if (!res.ok) throw new Error(String(res.status))
        const { renderPageAsImage } = await import('unpdf')
        const url = await renderPageAsImage(new Uint8Array(await res.arrayBuffer()), page, {
          scale: 1.5,
          toDataURL: true,
        })
        if (live) setSrc(url)
      } catch {
        if (live) setFailed(true)
      }
    })()
    return () => {
      live = false
    }
  }, [documentId, page])

  if (failed) return <p style={textStyles.caption}>The page could not be drawn here.</p>
  if (!src) return <p style={textStyles.caption}>Drawing page {page}…</p>
  const pct = (n: number) => `${Math.round(n * 10000) / 100}%`
  return (
    <div style={{ position: 'relative', border: `1px solid ${colours.border}`, maxWidth: '900px' }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a drawn page, not a site image */}
      <img src={src} alt={`Page ${page} of the document`} style={{ display: 'block', width: '100%' }} />
      {box && (
        <div
          data-testid="source-box"
          style={{
            position: 'absolute',
            left: pct(box[0]),
            top: pct(box[1]),
            width: pct(box[2] - box[0]),
            height: pct(box[3] - box[1]),
            border: `2px solid ${colours.amber}`,
            backgroundColor: colours.amberBg,
            opacity: 0.6,
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  )
}

export function SourceView({
  documentId,
  fileKind,
  place,
  sourceText,
}: {
  documentId: string
  fileKind: FileKind
  place: StoredPlace | null
  sourceText: string | null
}) {
  if (place?.kind === 'sheet') {
    return (
      <p style={textStyles.sectionSubtitle}>
        Read from sheet {place.sheet}, {place.cell ? `cell ${place.cell}` : `row ${place.row}`}
        {sourceText ? `: ${quote(sourceText)}` : '.'}
      </p>
    )
  }
  if (place?.kind === 'table') {
    return (
      <p style={textStyles.sectionSubtitle}>
        Read from line {place.line} of the document&apos;s table
        {place.row ? `: ${quote(place.row)}` : sourceText ? `: ${quote(sourceText)}` : '.'}
      </p>
    )
  }
  if (!sourceText) {
    return (
      <p style={textStyles.sectionSubtitle}>
        This value was typed in by a person, not read from the document.
      </p>
    )
  }
  if (!place) {
    return (
      <p style={textStyles.sectionSubtitle}>
        This value was read before arbor kept where on the page each value is, so only the text it was read
        from was kept: {quote(sourceText)}
      </p>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
      <p style={textStyles.sectionSubtitle}>
        Read from {quote(sourceText)}, on page {place.page}
        {place.kind === 'line' ? `, line ${place.line}` : ''}.
      </p>
      {fileKind === 'pdf' && (
        <PdfPage documentId={documentId} page={place.page} box={place.kind === 'box' ? place.box : null} />
      )}
      {fileKind === 'picture' && (
        // eslint-disable-next-line @next/next/no-img-element -- the person's own photo, served with its ownership check
        <img
          src={`/api/documents/${documentId}/file`}
          alt="The document"
          style={{ maxWidth: '900px', width: '100%', border: `1px solid ${colours.border}` }}
        />
      )}
    </div>
  )
}
