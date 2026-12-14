// Layer 1. What a document says, without AI: the text a digital PDF carries. A
// photo or a scan carries none, and says so rather than reading as an empty page.

import type { ExtractionInput } from './types'
import type { DocumentText } from './document-text'
import { isReadable, lineText, oneLine, toLines, type Line } from './page-lines'
import { readPdfItems, readPdfPageImages, UnreadablePdfError, type PdfItems } from './pdf-text'
import { judgePicture, ocrImage, type OcrResult } from './ocr'
import {
  cleanPixels,
  decodePicture,
  encodePng,
  PICTURE_KINDS,
  rotatePixels,
  type PictureKind,
} from './picture-clean'
import { readTextDocument, type TextKind } from './text-documents'
import { MIME } from '@/lib/upload/file-kinds'

/** Pages read from one document; a longer one is marked as partly read. */
export const MAX_READ_PAGES = 30

export type Unreadable = 'picture' | 'unfinished' | 'damaged' | 'locked' | 'broken'

export interface DocumentReading {
  /** Width and height are a PDF text page's size, where its cells are placed (refocus 4F.4). */
  pages: { pageNumber: number; lines: Line[]; width?: number; height?: number }[]
  /** Set when only part of the document was read. */
  partlyRead: string | null
  /** Set when none of it was. */
  unreadable: Unreadable | null
  /** Files attached to a saved email, which are not read as part of it (refocus 4B.11). */
  attachments?: string[]
  /** Pages read from a picture rather than from text the file carries (refocus 4D.2). */
  picturePages?: number[]
  /** Each line read from a picture, by its text, with how sure the engine was of it (0 to 1). */
  pictureLines?: Record<string, number>
}

/** What the person is told, for each way a document has no text. */
export const UNREADABLE_MESSAGE: Record<Unreadable, string> = {
  picture: 'Arbor could not read this photo or scan: it is too blurred, faint or dark.',
  unfinished: 'Arbor could not finish reading this picture in time.',
  damaged: 'This picture is damaged and could not be opened. Take or export it again and upload that.',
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

/** How a picture is read: injectable, so tests of the rest need no engine. */
export interface PictureReader {
  ocr: (bytes: Uint8Array) => Promise<OcrResult>
  pageImages: (bytes: Uint8Array, pages: readonly number[]) => Promise<Map<number, Uint8Array>>
}

const PICTURES: PictureReader = { ocr: b => ocrImage(b), pageImages: readPdfPageImages }

/** OCR that ran out of time, or failed, is "not read yet": never a reading, never a rejection (4D.8). */
async function tryOcr(pictures: PictureReader, bytes: Uint8Array): Promise<OcrResult | 'unfinished'> {
  try {
    return await pictures.ocr(bytes)
  } catch {
    return 'unfinished'
  }
}

/** A picture's lines, and each line's confidence by its text; null when it cannot be read. */
function pictureLinesOf(result: OcrResult): { lines: Line[]; confidence: Record<string, number> } | null {
  if (!judgePicture(result).readable) return null
  const lines: Line[] = []
  const confidence: Record<string, number> = {}
  for (const l of result.lines) {
    const line = oneLine(l.words.map(w => w.item))
    if (line.length === 0) continue
    lines.push(line)
    const text = lineText(line)
    confidence[text] = Math.min(confidence[text] ?? 1, l.confidence)
  }
  return { lines, confidence }
}

const sureWords = (r: OcrResult) =>
  r.words.filter(w => w.confidence >= 0.6 && /[A-Za-z0-9]/.test(w.text)).length
const meanConfidence = (r: OcrResult) =>
  r.words.length ? r.words.reduce((n, w) => n + w.confidence, 0) / r.words.length : 0

/**
 * A picture read as well as it can be (refocus 4D.3): the original first; if
 * that is weak, the cleaned copy; if neither can be read, the cleaned copy
 * turned a quarter, half and three quarters round. The reading with the most
 * words the engine is sure of is kept. Nothing cleaned is stored.
 */
async function readPicture(
  bytes: Uint8Array,
  kind: PictureKind,
  pictures: PictureReader,
): Promise<{ lines: Line[]; confidence: Record<string, number> } | 'damaged' | 'unfinished' | null> {
  let pixels: Awaited<ReturnType<typeof decodePicture>>
  try {
    pixels = await decodePicture(bytes, kind)
  } catch {
    return 'damaged'
  }
  const original = kind === 'jpeg' || kind === 'png' ? bytes : encodePng(pixels)
  const cleaned = () => cleanPixels(pixels)
  const attempts: (() => Uint8Array)[] = [
    () => original,
    () => encodePng(cleaned()),
    ...([1, 2, 3] as const).map(q => () => encodePng(rotatePixels(cleaned(), q))),
  ]
  let best: { lines: Line[]; confidence: Record<string, number> } | null = null
  let bestScore = -1
  let unfinished = false
  for (let i = 0; i < attempts.length; i++) {
    // Turning the picture round is only for one nothing could be read from.
    if (i >= 2 && best) break
    const result = await tryOcr(pictures, attempts[i]())
    if (result === 'unfinished') {
      unfinished = true
      continue
    }
    const read = pictureLinesOf(result)
    const score = sureWords(result)
    if (read && score > bestScore) {
      best = read
      bestScore = score
    }
    // A clear original needs no clean-up.
    if (i === 0 && read && meanConfidence(result) >= 0.85) break
  }
  return best ?? (unfinished ? 'unfinished' : null)
}

export async function readDocument(
  base64: string,
  mediaType: ExtractionInput['mediaType'] | string,
  readItems: (bytes: Uint8Array, maxPages: number) => Promise<PdfItems> = readPdfItems,
  pictures: PictureReader = PICTURES,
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
  // A photo (refocus 4D.3, 4D.5): read by OCR, self-run, cleaned up when it
  // helps, or judged unreadable (4D.4). HEIC and TIFF are read the same way.
  const pictureKind = PICTURE_KINDS[mediaType]
  if (pictureKind) {
    const read = await readPicture(Buffer.from(base64, 'base64'), pictureKind, pictures)
    if (read === 'damaged' || read === 'unfinished') return none(read)
    if (!read) return none('picture')
    return {
      pages: [{ pageNumber: 1, lines: read.lines }],
      partlyRead: null,
      unreadable: null,
      picturePages: [1],
      pictureLines: read.confidence,
    }
  }
  if (mediaType !== 'application/pdf') return none('picture')

  let items: PdfItems
  try {
    items = await readItems(Buffer.from(base64, 'base64'), MAX_READ_PAGES)
  } catch (err) {
    if (err instanceof UnreadablePdfError) return none(err.locked ? 'locked' : 'broken')
    throw err
  }

  const all = items.pages.map((page, i) => ({
    pageNumber: i + 1,
    lines: toLines(page),
    ...(items.sizes?.[i] ? items.sizes[i] : {}),
  }))
  const textPages = all.filter(p => isReadable(p.lines))

  // Pages with no text of their own are scans (refocus 4D.2): their picture is
  // read by OCR. The true text of every other page is kept as it is.
  const scanned = all.filter(p => !isReadable(p.lines)).map(p => p.pageNumber)
  // A page whose picture cannot be taken out is a page not read, not a failed document.
  const images =
    scanned.length > 0
      ? await pictures
          .pageImages(Buffer.from(base64, 'base64'), scanned)
          .catch(() => new Map<number, Uint8Array>())
      : new Map<number, Uint8Array>()
  const pictureLines: Record<string, number> = {}
  const picturePages: number[] = []
  const unfinished: number[] = []
  const pagesFromPictures: DocumentReading['pages'] = []
  for (const n of scanned) {
    const image = images.get(n)
    const read = image ? await readPicture(image, 'png', pictures) : null
    if (read === 'unfinished') {
      unfinished.push(n)
      continue
    }
    if (!read || read === 'damaged') continue
    pagesFromPictures.push({ pageNumber: n, lines: read.lines })
    picturePages.push(n)
    Object.assign(pictureLines, read.confidence)
  }
  const pages = [...textPages, ...pagesFromPictures].sort((a, b) => a.pageNumber - b.pageNumber)
  if (pages.length === 0) return none(unfinished.length > 0 ? 'unfinished' : 'picture')

  const problems: string[] = []
  if (items.pageCount > items.pages.length)
    problems.push(`Only the first ${items.pages.length} of ${items.pageCount} pages were read`)
  if (picturePages.length > 0)
    problems.push(
      `${listed(picturePages)} ${picturePages.length === 1 ? 'was' : 'were'} read from a picture: check ${picturePages.length === 1 ? 'its' : 'their'} figures against it`,
    )
  if (unfinished.length > 0) problems.push(`${listed(unfinished)} could not be read in time`)
  const unread = scanned.filter(n => !picturePages.includes(n) && !unfinished.includes(n))
  if (unread.length > 0) problems.push(`${listed(unread)} could not be read`)
  return {
    pages,
    partlyRead: problems.length ? `${problems.join('. ')}.` : null,
    unreadable: null,
    ...(picturePages.length ? { picturePages, pictureLines } : {}),
  }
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
