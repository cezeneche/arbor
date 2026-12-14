// Refocus 4D.2, 4D.8: how a document with pictures is read, with the engine
// replaced so the rules can be checked fast. The engine itself is tested on
// real pictures in ocr.test.ts and picture-clean.test.ts.
import { readDocument, type PictureReader } from '../read-text'
import type { OcrResult } from '../ocr'
import type { PdfItems } from '../pdf-text'
import { encodePng } from '../picture-clean'

// Real (tiny) pictures, so they decode; each remembers its page. A cleaned or
// turned copy is a new picture, in which the stand-in engine finds nothing.
const pageOf = new WeakMap<Uint8Array, number>()
const picture = (page: number) => {
  const png = encodePng({ width: 4, height: 4, data: new Uint8Array(64).fill(255) })
  pageOf.set(png, page)
  return png
}
const empty: OcrResult = { words: [], lines: [], width: 0, height: 0 }

const word = (text: string, y: number, confidence = 0.95) => ({
  text,
  confidence,
  item: { text, x: 10, y, width: text.length * 8, height: 12 },
})
const result = (...texts: string[]): OcrResult => {
  const words = texts.map((t, i) => word(t, 20 + i * 20))
  return { words, lines: words.map(w => ({ words: [w], confidence: w.confidence })), width: 600, height: 800 }
}
const textPage = [{ text: 'Total consumption 48,250 kWh', x: 50, y: 40, width: 200, height: 10 }]
const scannedPdf = (pages: number, withText: number[] = []): PdfItems => ({
  pages: [...Array(Math.min(pages, 30)).keys()].map(i => (withText.includes(i + 1) ? textPage : [])),
  pageCount: pages,
})
const reader = (ocr: (page: number) => Promise<OcrResult>): PictureReader => ({
  ocr: async b => (pageOf.has(b) ? ocr(pageOf.get(b)!) : empty),
  pageImages: async (_b, pages) => new Map(pages.map(n => [n, picture(n)])),
})
const good = async () => result('Delivery note 88340', 'Qty 3.9 tonnes', 'Item tube')

it('reports a page that took too long as not read in time, and reads the rest (4D.8)', async () => {
  const pictures = reader(async page => {
    if (page === 2) throw new Error('The picture took too long to read.')
    return good()
  })
  const r = await readDocument('', 'application/pdf', async () => scannedPdf(3, [1]), pictures)
  expect(r.unreadable).toBeNull()
  expect(r.pages.map(p => p.pageNumber)).toEqual([1, 3])
  expect(r.picturePages).toEqual([3])
  expect(r.partlyRead).toBe(
    'Page 3 was read from a picture: check its figures against it. Page 2 could not be read in time.',
  )
})

it('says a photo it could not finish is not read yet, never that it is unreadable or wrong', async () => {
  const photo = Buffer.from(picture(1)).toString('base64')
  const r = await readDocument(photo, 'image/png', undefined, {
    ocr: async () => {
      throw new Error('worker died')
    },
    pageImages: async () => new Map(),
  })
  expect(r).toMatchObject({ unreadable: 'unfinished', pages: [] })
})

it('refuses a picture it cannot open, politely (4D.3)', async () => {
  const r = await readDocument(
    Buffer.from('not a picture').toString('base64'),
    'image/jpeg',
    undefined,
    reader(good),
  )
  expect(r).toMatchObject({ unreadable: 'damaged', pages: [] })
})

it('reads the first 30 pages of a longer scan and says so (4D.8)', async () => {
  const r = await readDocument('', 'application/pdf', async () => scannedPdf(31), reader(good))
  expect(r.pages).toHaveLength(30)
  expect(r.partlyRead).toMatch(
    /^Only the first 30 of 31 pages were read\. Pages 1, 2, .* and 30 were read from a picture/,
  )
})

it('keeps the true text of text pages and does not run OCR on them (4D.2)', async () => {
  const seen: number[] = []
  const pictures = reader(async page => {
    seen.push(page)
    return good()
  })
  await readDocument('', 'application/pdf', async () => scannedPdf(3, [1, 3]), pictures)
  expect(seen).toEqual([2])
})

it('treats a page picture it cannot take out as a page not read, not a failed document', async () => {
  const pictures: PictureReader = {
    ocr: good,
    pageImages: async () => {
      throw new Error('broken image')
    },
  }
  const r = await readDocument('', 'application/pdf', async () => scannedPdf(2, [1]), pictures)
  expect(r.pages.map(p => p.pageNumber)).toEqual([1])
  expect(r.partlyRead).toBe('Page 2 could not be read.')
})
