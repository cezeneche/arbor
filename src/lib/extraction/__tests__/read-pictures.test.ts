// Refocus 4D.2, 4D.8: how a document with pictures is read, with the engine
// replaced so the rules can be checked fast. The engine itself is tested on
// real pictures in ocr.test.ts.
import { readDocument, type PictureReader } from '../read-text'
import type { OcrResult } from '../ocr'
import type { PdfItems } from '../pdf-text'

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
const reader = (ocr: PictureReader['ocr']): PictureReader => ({
  ocr,
  pageImages: async (_b, pages) => new Map(pages.map(n => [n, new Uint8Array([n])])),
})

it('reports a page that took too long as not read in time, and reads the rest (4D.8)', async () => {
  const pictures = reader(async b => {
    if (b[0] === 2) throw new Error('The picture took too long to read.')
    return result('Delivery note 88340', 'Qty 3.9 tonnes', 'Item tube')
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
  const r = await readDocument(
    '',
    'image/jpeg',
    undefined,
    reader(async () => {
      throw new Error('worker died')
    }),
  )
  expect(r).toMatchObject({ unreadable: 'unfinished', pages: [] })
})

it('reads the first 30 pages of a longer scan and says so (4D.8)', async () => {
  const r = await readDocument(
    '',
    'application/pdf',
    async () => scannedPdf(31),
    reader(async () => result('Note 1', 'Qty 1 kg', 'Item a')),
  )
  expect(r.pages).toHaveLength(30)
  expect(r.partlyRead).toMatch(
    /^Only the first 30 of 31 pages were read\. Pages 1, 2, .* and 30 were read from a picture/,
  )
})

it('keeps the true text of text pages and does not run OCR on them (4D.2)', async () => {
  const seen: number[] = []
  const pictures: PictureReader = {
    ocr: async b => {
      seen.push(b[0])
      return result('Note 1', 'Qty 1 kg', 'Item a')
    },
    pageImages: async (_b, pages) => new Map(pages.map(n => [n, new Uint8Array([n])])),
  }
  await readDocument('', 'application/pdf', async () => scannedPdf(3, [1, 3]), pictures)
  expect(seen).toEqual([2])
})

it('treats a page picture it cannot take out as a page not read, not a failed document', async () => {
  const pictures: PictureReader = {
    ocr: async () => result('x'),
    pageImages: async () => {
      throw new Error('broken image')
    },
  }
  const r = await readDocument('', 'application/pdf', async () => scannedPdf(2, [1]), pictures)
  expect(r.pages.map(p => p.pageNumber)).toEqual([1])
  expect(r.partlyRead).toBe('Page 2 could not be read.')
})
