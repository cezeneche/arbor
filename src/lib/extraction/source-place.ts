// Where on the original each value was read (refocus 4F.4). Layer 1, pure.
//
// The readers keep the text each value was read from. Here that text is found
// again among the document's lines, so review can show it in place:
// - on a PDF page with text of its own, a box, as parts of the page's width
//   and height, so it can be drawn over the page at any size;
// - on a page read from a picture, or in a text file or an email, a line. A
//   picture's words are placed on the cleaned, perhaps turned, copy the engine
//   read, so a box would not sit on the original.
// Sheets keep their own sheet and cell, and lines their row (4B, 4E.1).
import { lineText, type Line } from './page-lines'
import { readDocument, type DocumentReading, type PictureReader } from './read-text'
import type { PdfItems } from './pdf-text'

export type SourcePlace =
  | { kind: 'box'; page: number; box: [number, number, number, number] }
  | { kind: 'line'; page: number; line: number }

const plain = (s: string) =>
  s
    .replace(/\s*\|\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()

function boxOf(
  lines: readonly Line[],
  width: number,
  height: number,
): [number, number, number, number] | null {
  const cells = lines.flat()
  if (cells.some(c => c.top === undefined || c.bottom === undefined) || width <= 0 || height <= 0) return null
  const x0 = Math.min(...cells.map(c => c.x))
  const x1 = Math.max(...cells.map(c => c.right))
  const y0 = Math.min(...cells.map(c => c.top!))
  const y1 = Math.max(...cells.map(c => c.bottom!))
  const part = (v: number, of: number) => Math.min(1, Math.max(0, v / of))
  return [part(x0, width), part(y0, height), part(x1, width), part(y1, height)]
}

export function placeOf(reading: DocumentReading, sourceText: string | null | undefined): SourcePlace | null {
  const wanted = (sourceText ?? '').split('\n').map(plain).filter(Boolean)
  if (wanted.length === 0) return null
  const pictures = new Set(reading.picturePages ?? [])
  for (const page of reading.pages) {
    const texts = page.lines.map(l => plain(lineText(l)))
    for (let i = 0; i + wanted.length <= texts.length; i++) {
      if (!wanted.every((w, k) => texts[i + k] === w)) continue
      const box =
        !pictures.has(page.pageNumber) && page.width && page.height
          ? boxOf(page.lines.slice(i, i + wanted.length), page.width, page.height)
          : null
      return box
        ? { kind: 'box', page: page.pageNumber, box }
        : { kind: 'line', page: page.pageNumber, line: i + 1 }
    }
  }
  return null
}

/** Each field's place, for the fields whose text was found again. */
export function placesOf(
  reading: DocumentReading,
  fields: readonly { fieldName: string; sourceText?: string | null }[],
): Record<string, SourcePlace> {
  const out: Record<string, SourcePlace> = {}
  for (const f of fields) {
    const place = placeOf(reading, f.sourceText)
    if (place && !out[f.fieldName]) out[f.fieldName] = place
  }
  return out
}

/** Pictures are not read again here: that is the engine's slow work, not a lookup. */
const NO_PICTURES: PictureReader = {
  ocr: async () => {
    throw new Error('Pictures are not read again to find a place.')
  },
  pageImages: async () => new Map(),
}

/**
 * The place of a value saved before places were kept, found by reading the
 * file's text again, as it was first read. Pictures are not read again, so a
 * value from a picture keeps only its text.
 */
export async function placeByReadingAgain(
  base64: string,
  mediaType: string,
  sourceText: string,
  readItems?: (bytes: Uint8Array, maxPages: number) => Promise<PdfItems>,
): Promise<SourcePlace | null> {
  const reading = await readDocument(base64, mediaType, readItems, NO_PICTURES)
  return placeOf({ ...reading, picturePages: reading.picturePages ?? [] }, sourceText)
}
