// Refocus 4D.3, with the real engine. Done when: each format has a test, a
// faded sample reads better than without clean-up (scored), and a damaged image
// is refused politely.
import { readFileSync } from 'fs'
import path from 'path'
import { readDocument } from '../read-text'
import { ocrImage, stopOcr } from '../ocr'
import { lineText } from '../page-lines'
import { DamagedPicture, decodePicture } from '../picture-clean'

jest.setTimeout(240_000)
afterAll(() => stopOcr())

const fixture = (f: string) => readFileSync(path.join(__dirname, 'fixtures/pictures', f))
// The figures printed on the receipt (case 13).
const FIGURES = ['61.42', '143.9', '88.38', '05/04/2026', '004418']
const score = (text: string) => FIGURES.filter(f => text.includes(f)).length

it('reads a faded receipt better with clean-up than without (scored)', async () => {
  const faded = fixture('faded-receipt.jpg')
  const raw = await ocrImage(faded)
  const without = score(raw.words.map(w => w.text).join(' '))
  const r = await readDocument(faded.toString('base64'), 'image/jpeg')
  const withCleanUp = score(
    r.pages
      .flatMap(p => p.lines.map(lineText))
      .join(' ')
      .replace(/ \| /g, ' '),
  )
  expect(without).toBeLessThanOrEqual(1)
  expect(withCleanUp).toBeGreaterThanOrEqual(4)
  expect(withCleanUp).toBeGreaterThan(without)
})

it.each([
  ['an iPhone HEIC photo', 'receipt.heic', 'image/heic'],
  ['a TIFF scan', 'receipt.tiff', 'image/tiff'],
])('reads %s', async (_, file, mime) => {
  const r = await readDocument(fixture(file).toString('base64'), mime)
  expect(r.unreadable).toBeNull()
  expect(r.picturePages).toEqual([1])
  expect(
    score(
      r.pages
        .flatMap(p => p.lines.map(lineText))
        .join(' ')
        .replace(/ \| /g, ' '),
    ),
  ).toBeGreaterThanOrEqual(4)
})

it('refuses a damaged picture politely, with a reason and nothing read', async () => {
  await expect(decodePicture(fixture('damaged.jpg'), 'jpeg')).rejects.toBeInstanceOf(DamagedPicture)
  const r = await readDocument(fixture('damaged.jpg').toString('base64'), 'image/jpeg')
  expect(r).toMatchObject({ unreadable: 'damaged', pages: [] })
})
