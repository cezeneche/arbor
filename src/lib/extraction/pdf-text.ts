// Layer 1. Reads the text a digital PDF already contains. No AI, no network.
//
// No path aliases or value imports from the app: the tests run this file under
// plain Node, because the PDF library is ESM only.

export interface TextItem {
  text: string
  x: number
  /** Distance from the top of the page, so reading order is ascending. */
  y: number
  width: number
  height: number
}

export interface PdfItems {
  pages: TextItem[][]
  /** Each read page's size as seen, in the units of its items (refocus 4F.4). */
  sizes?: { width: number; height: number }[]
  /** Pages in the file, which may be more than were read. */
  pageCount: number
}

export class UnreadablePdfError extends Error {
  readonly locked: boolean
  constructor(locked: boolean) {
    super(locked ? 'The PDF is password protected.' : 'The PDF could not be opened.')
    this.name = 'UnreadablePdfError'
    this.locked = locked
  }
}

/** A page with more pieces of text than this is not a business document. */
const MAX_ITEMS_PER_PAGE = 50_000

type Matrix = number[]
const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]

export async function readPdfItems(bytes: Uint8Array, maxPages: number): Promise<PdfItems> {
  const { getDocumentProxy } = await import('unpdf')
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
  try {
    // A copy: the library takes ownership of the buffer it is given.
    pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 })
  } catch (err) {
    throw new UnreadablePdfError((err as Error)?.name === 'PasswordException')
  }
  try {
    const pages: TextItem[][] = []
    const sizes: { width: number; height: number }[] = []
    for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
      const page = await pdf.getPage(n)
      // The viewport turns PDF space, which starts bottom left and may be
      // rotated, into the page as it is seen.
      const viewport = page.getViewport({ scale: 1 })
      const view = viewport.transform as Matrix
      sizes.push({ width: viewport.width, height: viewport.height })
      const content = await page.getTextContent()
      const items: TextItem[] = []
      for (const raw of content.items.slice(0, MAX_ITEMS_PER_PAGE)) {
        if (!('str' in raw) || raw.str === '') continue
        const at = multiply(view, raw.transform as Matrix)
        // Text not running left to right across the page: a watermark or a
        // margin note, which would be spliced into the lines it crosses.
        if (Math.abs(at[1]) > Math.abs(at[0])) continue
        items.push({
          text: raw.str,
          x: at[4],
          y: at[5],
          width: raw.width,
          height: raw.height || Math.hypot(at[2], at[3]),
        })
      }
      pages.push(items)
      page.cleanup()
    }
    return { pages, sizes, pageCount: pdf.numPages }
  } finally {
    await pdf.loadingTask?.destroy()
  }
}

/**
 * Each listed page's picture, as a PNG: the largest image on the page, which on
 * a scanned page is the scan itself (refocus 4D.2). Pages with no image are
 * left out. Only pages with no text of their own are asked for, so the true
 * text of every other page is kept.
 */
export async function readPdfPageImages(
  bytes: Uint8Array,
  pageNumbers: readonly number[],
): Promise<Map<number, Uint8Array>> {
  const { getDocumentProxy, extractImages } = await import('unpdf')
  const out = new Map<number, Uint8Array>()
  if (pageNumbers.length === 0) return out
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 })
  } catch (err) {
    throw new UnreadablePdfError((err as Error)?.name === 'PasswordException')
  }
  try {
    for (const n of pageNumbers) {
      if (n < 1 || n > pdf.numPages) continue
      const images = await extractImages(pdf, n, { format: 'png' })
      const largest = images.sort((a, b) => b.width * b.height - a.width * a.height)[0]
      if (largest) out.set(n, largest.data)
    }
    return out
  } finally {
    await pdf.loadingTask?.destroy()
  }
}
