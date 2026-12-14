// Refocus 4D.2, 4D.4, 4D.5: pictures read by the self-run engine (Tesseract),
// on the free test set's own photos and scans.

import { execFileSync } from 'child_process'
import path from 'path'
import { readFileSync } from 'fs'
import { readDocument, type PictureReader } from '../read-text'
import type { PdfItems } from '../pdf-text'
import { readByLabels } from '../label-reader'
import { markPictureFields, PICTURE_CHECK } from '../picture-fields'
import { lineText } from '../page-lines'
import { ocrImage, stopOcr } from '../ocr'

jest.setTimeout(120_000)
afterAll(() => stopOcr())

const b64 = (path: string) => readFileSync(path).toString('base64')
const input = (f: string) => b64(`eval/arbor_messy/inputs/${f}`)
// The PDF library is ESM only, so a PDF's text and page pictures are taken out
// under plain Node, as in production (see pdf-text.test.ts); the rest, the
// engine included, runs here for real.
const ROOT = path.join(__dirname, '../../../..')
function pdfParts(file: string): { items: PdfItems; images: Record<number, string> } {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--no-warnings',
        '--input-type=module',
        '-e',
        `import { readFileSync } from 'fs'
         import { readPdfItems, readPdfPageImages } from './src/lib/extraction/pdf-text.ts'
         const bytes = new Uint8Array(readFileSync(${JSON.stringify(file)}))
         const items = await readPdfItems(bytes, 30)
         const all = [...Array(items.pageCount).keys()].map(i => i + 1)
         const images = Object.fromEntries([...(await readPdfPageImages(bytes, all))].map(([n, b]) => [n, Buffer.from(b).toString('base64')]))
         console.log(JSON.stringify({ items, images }))`,
      ],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    ),
  )
}
async function readPdf(file: string) {
  const { items, images } = pdfParts(file)
  const pictures: PictureReader = {
    ocr: b => ocrImage(b),
    pageImages: async (_b, pages) =>
      new Map(pages.filter(n => images[n]).map(n => [n, new Uint8Array(Buffer.from(images[n], 'base64'))])),
  }
  return readDocument(readFileSync(file).toString('base64'), 'application/pdf', async () => items, pictures)
}

const allText = (r: Awaited<ReturnType<typeof readDocument>>) =>
  r.pages.flatMap(p => p.lines.map(lineText)).join('\n')

it('reads a photographed fuel receipt into lines, each with the engine’s confidence (case 13)', async () => {
  const r = await readDocument(input('13_fuel_receipt_photo.jpg'), 'image/jpeg')
  expect(r.unreadable).toBeNull()
  expect(r.picturePages).toEqual([1])
  expect(allText(r)).toMatch(/61\.42/)
  expect(allText(r)).toMatch(/004418/)
  expect(Object.values(r.pictureLines ?? {}).every(c => c >= 0 && c <= 1)).toBe(true)
})

it('refuses the unreadable photo and reads the receipt (4D.4: case 16 refused, case 13 not)', async () => {
  const r = await readDocument(input('16_unreadable_photo.jpg'), 'image/jpeg')
  expect(r.unreadable).toBe('picture')
  expect(r.pages).toEqual([])
})

it('reads a scanned delivery note from its page picture (case 14)', async () => {
  const r = await readPdf('eval/arbor_messy/inputs/14_delivery_note_scan.pdf')
  expect(r.picturePages).toEqual([1])
  expect(allText(r)).toMatch(/88340/)
  expect(r.partlyRead).toBe('Page 1 was read from a picture: check its figures against it.')
})

it('reads a mixed PDF: the text page as text, the scanned page by OCR, and says which is which', async () => {
  const r = await readPdf(path.join(__dirname, 'fixtures/pictures/mixed-bill-and-scan.pdf'))
  expect(r.pages.map(p => p.pageNumber)).toEqual([1, 2])
  expect(r.picturePages).toEqual([2])
  expect(allText(r)).toMatch(/Total consumption 48,250 kWh/)
  expect(allText(r)).toMatch(/88340/)
  expect(r.partlyRead).toBe('Page 2 was read from a picture: check its figures against it.')
})

it('reads an invoice photo by its labels, every value flagged to be checked against the picture (case 15)', async () => {
  const r = await readDocument(input('15_invoice_photo.jpg'), 'image/jpeg')
  const fields = markPictureFields(readByLabels('SUPPLIER_INVOICE', r.pages), r)
  const read = Object.fromEntries(fields.filter(f => (f.rawValue ?? '').trim()).map(f => [f.fieldName, f]))
  expect(read.invoice_number.rawValue).toBe('ICD-2026-5512')
  expect(read.invoice_date.rawValue).toBe('22.03.2026')
  expect(Object.values(read).every(f => f.flagged && f.flagReason?.includes(PICTURE_CHECK))).toBe(true)
})
