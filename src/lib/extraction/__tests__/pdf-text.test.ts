// The PDF library is ESM only, so the reader runs under plain Node here, as it
// does in production, rather than through Jest's module loader.
import { execFileSync } from 'child_process'
import path from 'path'

const ROOT = path.join(__dirname, '../../../..')
const run = (body: string) =>
  JSON.parse(
    execFileSync(
      process.execPath,
      [
        '--no-warnings',
        '--input-type=module',
        '-e',
        `import { readFileSync } from 'fs'
         import { readPdfItems } from './src/lib/extraction/pdf-text.ts'
         const file = f => new Uint8Array(readFileSync('eval/arbor_messy/inputs/' + f))
         ${body}`,
      ],
      { cwd: ROOT, encoding: 'utf8' },
    ),
  )

it('reads every piece of text with its place on the page', () => {
  const { pages, pageCount } = run(
    `console.log(JSON.stringify(await readPdfItems(file('06_electricity_uk_dates.pdf'), 30)))`,
  )
  expect(pageCount).toBe(1)
  const title = pages[0].find((i: { text: string }) => i.text === 'Severn Valley Energy')
  expect(title.x).toBeGreaterThan(0)
  // From the top: the letterhead comes before everything else.
  expect(
    Math.min(...pages[0].filter((i: { text: string }) => i.text.trim()).map((i: { y: number }) => i.y)),
  ).toBe(title.y)
})

it('finds no text in a scan, rather than failing', () => {
  const { pages } = run(
    `console.log(JSON.stringify(await readPdfItems(file('14_delivery_note_scan.pdf'), 30)))`,
  )
  expect(pages.flat()).toEqual([])
})

it('stops at the page limit and says how many there were', () => {
  expect(
    run(`const r = await readPdfItems(file('34_customs_40_items.pdf'), 1)
         console.log(JSON.stringify([r.pages.length, r.pageCount > 1]))`),
  ).toEqual([1, true])
})

it('says a broken file could not be opened', () => {
  expect(
    run(`try { await readPdfItems(new TextEncoder().encode('%PDF-1.4 nonsense'), 30); console.log('"read"') }
         catch (e) { console.log(JSON.stringify([e.name, e.locked])) }`),
  ).toEqual(['UnreadablePdfError', false])
})
