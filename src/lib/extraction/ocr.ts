// Layer 1. Reads a picture of text with Tesseract, self-run (refocus 4D.1,
// 4D.4, 4D.5). Nothing is sent to another company: the engine and its English
// model ship with the app and are never fetched at run time.
//
// Each word keeps its place on the picture and the engine's confidence in it.
// The words become TextItems, so a picture is turned into lines by the same
// code as a PDF's text, and read by the same label and goods-line readers.
//
// Whether a picture can be read is judged from what the engine found, not by a
// model: too few words it is sure of, and the picture is unreadable (4D.4).
import path from 'node:path'
import type { TextItem } from './pdf-text'

export interface OcrWord {
  text: string
  /** 0 to 1. */
  confidence: number
  item: TextItem
}

export interface OcrLine {
  words: OcrWord[]
  /** The least sure word on the line: what the line can be trusted at. */
  confidence: number
}

export interface OcrResult {
  words: OcrWord[]
  /** The engine's own lines, in reading order. */
  lines: OcrLine[]
  width: number
  height: number
}

/** Longest a page may take before it is left as "could not be read yet" (4D.8). */
export const OCR_PAGE_TIMEOUT_MS = 30_000

type Worker = Awaited<ReturnType<(typeof import('tesseract.js'))['createWorker']>>
let worker: Promise<Worker> | null = null

/** One engine per process: starting one takes most of a second. */
function engine(): Promise<Worker> {
  if (!worker) {
    worker = (async () => {
      const { createWorker } = await import('tesseract.js')
      // The model ships with the app (@tesseract.js-data/eng): never fetched.
      const langPath = path.join(
        path.dirname(require.resolve('@tesseract.js-data/eng/package.json')),
        '4.0.0_best_int',
      )
      return createWorker('eng', 1, { langPath, gzip: true, cacheMethod: 'none' })
    })()
    worker.catch(() => {
      worker = null
    })
  }
  return worker
}

/** Stops the engine, so a test or a timed-out page leaves nothing running. */
export async function stopOcr(): Promise<void> {
  const w = worker
  worker = null
  if (w) await (await w).terminate().catch(() => undefined)
}

export class OcrTimeout extends Error {
  constructor() {
    super('The picture took too long to read.')
    this.name = 'OcrTimeout'
  }
}

interface TesseractWord {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

export async function ocrImage(bytes: Uint8Array, timeoutMs = OCR_PAGE_TIMEOUT_MS): Promise<OcrResult> {
  const w = await engine()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OcrTimeout()), timeoutMs)
  })
  try {
    const { data } = await Promise.race([w.recognize(Buffer.from(bytes), {}, { blocks: true }), timedOut])
    const toWord = (x: TesseractWord): OcrWord => ({
      text: x.text,
      confidence: Math.max(0, Math.min(1, x.confidence / 100)),
      item: {
        text: x.text,
        x: x.bbox.x0,
        y: x.bbox.y0,
        width: x.bbox.x1 - x.bbox.x0,
        height: x.bbox.y1 - x.bbox.y0,
      },
    })
    const rawLines = (data.blocks ?? []).flatMap(b =>
      b.paragraphs.flatMap(p =>
        p.lines.map(l => (l.words as unknown as TesseractWord[]).filter(x => x.text.trim() !== '')),
      ),
    )
    const lines: OcrLine[] = rawLines
      .filter(l => l.length > 0)
      .map(l => {
        const ws = l.map(toWord)
        return { words: ws, confidence: Math.min(...ws.map(x => x.confidence)) }
      })
    const raw = rawLines.flat()
    const words = lines.flatMap(l => l.words)
    const width = Math.max(0, ...raw.map(x => x.bbox.x1))
    const height = Math.max(0, ...raw.map(x => x.bbox.y1))
    return { words, lines, width, height }
  } catch (err) {
    // A page that ran too long may have left the engine busy: start afresh.
    if (err instanceof OcrTimeout) await stopOcr()
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** Words the engine is reasonably sure of: letters or digits, at 60% or more. */
const SURE = 0.6
const MIN_SURE_WORDS = 3

/**
 * Whether a picture could be read (4D.4), judged without a model from what the
 * engine found. A blurred, dark or empty photo yields a few scraps it is unsure
 * of; that is "could not be read", never a reading.
 */
export function judgePicture(result: OcrResult): { readable: true } | { readable: false; why: string } {
  const real = result.words.filter(w => /[A-Za-z0-9]/.test(w.text))
  const sure = real.filter(w => w.confidence >= SURE)
  if (sure.length < MIN_SURE_WORDS) {
    return {
      readable: false,
      why: 'The picture is too blurred, faint or dark to read: arbor found no words it could be sure of.',
    }
  }
  return { readable: true }
}
