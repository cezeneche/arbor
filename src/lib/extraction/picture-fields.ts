// Layer 1. Values read from a picture are shown for checking beside it
// (refocus 4D.5, 4D.7). Pure.
//
// The engine's confidence is not enough: Tesseract read a handwritten 14,320
// as 14,220 at 88%, above the 0.85 review threshold (docs/design/ocr-comparison.md).
// So every value from a picture is flagged, whatever its confidence, at the
// confidence of the least sure word on its line. A figure that a picture could
// have turned a thousand-fold, by reading a comma as a point or the reverse,
// names both readings.
import type { DocumentReading } from './read-text'
import type { ExtractedFieldResult } from './types'

export const PICTURE_CHECK = 'Read from a picture: check it against the picture before saving.'

/** Below this, the engine has not recovered the line: its values are not read (4D.6). */
export const UNREADABLE_BELOW = 0.6

export const COULD_NOT_READ =
  'Could not be read clearly from the picture. Type it in from the picture; it is saved as Declared.'

const shown = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 6 })

/** "4.120" or "4,120": one group of three after a single separator. */
function thousandFoldSlip(raw: string): string | null {
  const m = /^(\d{1,3})([.,])(\d{3})$/.exec(raw.trim())
  if (!m) return null
  const small = Number(`${m[1]}.${m[3]}`)
  const big = Number(`${m[1]}${m[3]}`)
  return `This could be ${shown(small)} or ${shown(big)}: a picture can turn a comma into a point.`
}

export function markPictureFields(
  fields: readonly ExtractedFieldResult[],
  reading: DocumentReading,
): ExtractedFieldResult[] {
  const pictures = reading.picturePages ?? []
  if (pictures.length === 0) return [...fields]
  const wholeDocument = reading.pages.every(p => pictures.includes(p.pageNumber))
  return fields.map(f => {
    if (!(f.rawValue ?? '').trim()) return f
    const lineConfidence = reading.pictureLines?.[f.sourceText.trim()]
    if (lineConfidence === undefined && !wholeDocument) return f
    // Never a guess: a value from a line the engine barely made out is left
    // empty, marked as not read, for the person to type in (rule 12).
    if (lineConfidence !== undefined && lineConfidence < UNREADABLE_BELOW) {
      return {
        ...f,
        rawValue: null,
        flagged: true,
        flagReason: COULD_NOT_READ,
        confidenceScore: lineConfidence,
      }
    }
    const reason = [thousandFoldSlip(f.rawValue ?? ''), PICTURE_CHECK, f.flagReason].filter(Boolean).join(' ')
    return {
      ...f,
      flagged: true,
      flagReason: reason,
      confidenceScore: Math.min(f.confidenceScore, lineConfidence ?? f.confidenceScore),
    }
  })
}
