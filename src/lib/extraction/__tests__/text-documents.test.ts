import { readFileSync } from 'node:fs'
import { readTextDocument } from '../text-documents'
import { lineText } from '../page-lines'
import { readGoodsLines } from '../goods-line-reader'

// Refocus 4B.10 and 4B.11: Word documents, plain text and saved emails become
// the same lines of cells a PDF does, so every existing reader reads them.
const input = (name: string) => new Uint8Array(readFileSync(`eval/arbor_messy/inputs/${name}`))
const fixture = (name: string) =>
  new Uint8Array(readFileSync(`src/lib/extraction/__tests__/fixtures/documents/${name}`))
const text = (r: Awaited<ReturnType<typeof readTextDocument>>) =>
  r.pages.flatMap(p => p.lines.map(lineText)).join('\n')

it('reads plain text line by line', async () => {
  const r = await readTextDocument(input('23_email_thread.txt'), 'txt')
  expect(r.unreadable).toBeNull()
  expect(text(r)).toContain('Feb was 31,400 kilos of S355 plate from Rheinstahl')
})

it('reads a saved email: its headers and its body, with its attachments named', async () => {
  const r = await readTextDocument(input('22_email_shipment.eml'), 'eml')
  expect(text(r)).toContain('Subject: shipment 88402')
  expect(text(r)).toContain('From: despatch@borusan.example')
  expect(text(r)).toContain('loaded today: 14.2 tonnes')
  expect(Array.isArray(r.attachments)).toBe(true)
})

it('reads a Word document, keeping a table row as one line of cells', async () => {
  const r = await readTextDocument(fixture('invoice.docx'), 'docx')
  expect(text(r)).toContain('Commercial invoice BMB-26-1101 Date 14 April 2026')
  const row = r.pages[0].lines.find(l => l[0]?.text === '7306 30 77')
  expect(row?.map(c => c.text)).toEqual(['7306 30 77', 'Welded steel tube 48.3', '4,120 kg'])
})

it('lets the goods-line reader read a Word invoice as it reads a PDF one', async () => {
  const r = await readTextDocument(fixture('invoice.docx'), 'docx')
  const rows = readGoodsLines('SUPPLIER_INVOICE', r.pages)
  const value = (f: string) => rows.find(x => x.fieldName === f)?.rawValue
  expect(value('lines[0].cn_code')).toBe('73063077')
  expect(value('lines[0].net_mass_kg')).toBe('4120')
  expect(value('invoice_number')).toBe('BMB-26-1101')
  expect(value('invoice_date')).toBe('2026-04-14')
})

it('says a damaged Word document could not be opened, rather than reading it as empty', async () => {
  const r = await readTextDocument(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]), 'docx')
  expect(r.unreadable).toBe('broken')
})

it("names an email's attachments, so the person knows to upload them on their own", async () => {
  const { attachmentsNote } = await import('../read-text')
  expect(attachmentsNote(['mill-cert.pdf'])).toBe(
    'This email has an attachment (mill-cert.pdf) that was not read with it. Upload it on its own.',
  )
  expect(attachmentsNote(['a.pdf', 'b.xlsx'])).toMatch(
    /2 attachments \(a\.pdf and b\.xlsx\) that were not read/,
  )
})
