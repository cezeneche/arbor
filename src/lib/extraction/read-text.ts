// Layer 1. What a document says, without AI: the text a digital PDF carries. A
// photo or a scan carries none, and says so rather than reading as an empty page.

import type { ExtractionInput } from './types'
import type { DocumentText } from './document-text'
import { isReadable, lineText, toLines, type Line } from './page-lines'
import { readPdfItems, UnreadablePdfError, type PdfItems } from './pdf-text'
import { readTextDocument, type TextKind } from './text-documents'
import { MIME } from '@/lib/upload/file-kinds'

/** Pages read from one document; a longer one is marked as partly read. */
export const MAX_READ_PAGES = 30

export type Unreadable = 'picture' | 'locked' | 'broken'

export interface DocumentReading {
  pages: { pageNumber: number; lines: Line[] }[]
  /** Set when only part of the document was read. */
  partlyRead: string | null
  /** Set when none of it was. */
  unreadable: Unreadable | null
  /** Files attached to a saved email, which are not read as part of it (refocus 4B.11). */
  attachments?: string[]
}

/** What the person is told, for each way a document has no text. */
export const UNREADABLE_MESSAGE: Record<Unreadable, string> = {
  picture: 'This is a photo or a scan, and Arbor cannot read pictures of text yet.',
  locked: 'This PDF is password protected. Save a copy without the password and upload that.',
  broken: 'This PDF could not be opened. Save it again as a PDF and upload that.',
}

/**
 * What the review screen says when a document could not be read (refocus 4A.5):
 * why, and that the person can type the figures in from it. Never a dead end.
 */
export function unreadableNote(kind: Unreadable): string {
  return `${UNREADABLE_MESSAGE[kind]} Type the figures in from the document; they are saved as Declared.`
}

const listed = (n: number[]) =>
  n.length === 1 ? `Page ${n[0]}` : `Pages ${n.slice(0, -1).join(', ')} and ${n.at(-1)}`

const TEXT_KINDS: Record<string, TextKind> = {
  [MIME.docx]: 'docx',
  [MIME.txt]: 'txt',
  [MIME.eml]: 'eml',
}

export async function readDocument(
  base64: string,
  mediaType: ExtractionInput['mediaType'] | string,
  readItems: (bytes: Uint8Array, maxPages: number) => Promise<PdfItems> = readPdfItems,
): Promise<DocumentReading> {
  const none = (unreadable: Unreadable): DocumentReading => ({ pages: [], partlyRead: null, unreadable })
  // Word, text and email (refocus 4B.10, 4B.11): read as lines, like a PDF's text.
  const textKind = TEXT_KINDS[mediaType]
  if (textKind) {
    const { pages, partlyRead, unreadable, attachments } = await readTextDocument(
      Buffer.from(base64, 'base64'),
      textKind,
    )
    return { pages, partlyRead, unreadable, ...(attachments.length ? { attachments } : {}) }
  }
  if (mediaType !== 'application/pdf') return none('picture')

  let items: PdfItems
  try {
    items = await readItems(Buffer.from(base64, 'base64'), MAX_READ_PAGES)
  } catch (err) {
    if (err instanceof UnreadablePdfError) return none(err.locked ? 'locked' : 'broken')
    throw err
  }

  const all = items.pages.map((page, i) => ({ pageNumber: i + 1, lines: toLines(page) }))
  const pages = all.filter(p => isReadable(p.lines))
  if (pages.length === 0) return none('picture')

  const problems: string[] = []
  if (items.pageCount > items.pages.length)
    problems.push(`Only the first ${items.pages.length} of ${items.pageCount} pages were read`)
  const pictures = all.filter(p => !isReadable(p.lines)).map(p => p.pageNumber)
  if (pictures.length > 0)
    problems.push(`${listed(pictures)} ${pictures.length === 1 ? 'has' : 'have'} no text that can be read`)
  return { pages, partlyRead: problems.length ? `${problems.join('. ')}.` : null, unreadable: null }
}

/** The same reading as the text Nucleos takes. */
export function toDocumentText(reading: DocumentReading): DocumentText {
  const pages = reading.pages.map(p => ({
    page_number: p.pageNumber,
    text: p.lines.map(lineText).join('\n'),
  }))
  return {
    text: pages.map(p => p.text).join('\n\n'),
    pages,
    truncated: reading.partlyRead !== null,
    truncationReason: reading.partlyRead,
    engine: 'pdf-text',
    meanConfidence: null,
  }
}

/** What the review says about a saved email's attachments: they are not read with it. */
export function attachmentsNote(names: string[]): string {
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  return `This email has ${names.length === 1 ? 'an attachment' : `${names.length} attachments`} (${list}) that ${names.length === 1 ? 'was' : 'were'} not read with it. Upload ${names.length === 1 ? 'it' : 'them'} on ${names.length === 1 ? 'its' : 'their'} own.`
}
