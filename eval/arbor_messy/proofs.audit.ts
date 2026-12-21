// Proofs that Arbor reads each kind of file it accepts (refocus 5.1). Each test
// reads one real file through the reader production uses and checks a value
// a person can see on it. Its title says which kind it proves and what the
// file is: "[proves pdf | the free test set] …". The supported-formats list
// (src/lib/formats.proven.json) is generated from these results by
// scripts/formats/prove.mjs; a kind with no passing proof drops off the list.
// Real files from the owner (O2) join with "| real files".
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { readDocument, toDocumentText } from '@/lib/extraction/read-text'
import { readSheets } from '@/lib/sheets/read-sheet'
import { classifyFile } from '@/lib/upload/file-kinds'
import { stopOcr } from '@/lib/extraction/ocr'
import type { TableKind } from '@/lib/extraction/table-reader'

afterAll(() => stopOcr())

const ROOT = process.cwd()
const FREE = (f: string) => path.join(ROOT, 'eval/arbor_messy/inputs', f)
const FIX = (f: string) => path.join(ROOT, 'src/lib/extraction/__tests__/fixtures', f)
const plain = (s: string) => s.replace(/\s*\|\s*/g, ' ')

/** The file is the kind it claims to be, judged by its bytes as uploads are. */
function kindOf(bytes: Uint8Array): { kind: string; mime: string } {
  const k = classifyFile(bytes)
  if (!('kind' in k)) throw new Error(`refused: ${k.refused}`)
  return k
}

async function documentText(file: string, expectKind: string): Promise<string> {
  const bytes = new Uint8Array(readFileSync(file))
  const k = kindOf(bytes)
  expect(k.kind).toBe(expectKind)
  const r = await readDocument(Buffer.from(bytes).toString('base64'), k.mime)
  expect(r.unreadable).toBeNull()
  return plain(toDocumentText(r).text)
}

function sheetCells(file: string, expectKind: string, table: TableKind, documentType: string): string[] {
  const bytes = new Uint8Array(readFileSync(file))
  expect(kindOf(bytes).kind).toBe(expectKind)
  const r = readSheets(bytes, table, documentType)
  if ('unreadable' in r) throw new Error(r.unreadable)
  return r.sheets.flatMap(s => s.columns.flatMap(c => [c.header, ...c.sample]))
}

jest.setTimeout(240_000)

it('[proves pdf | the free test set] reads the consumption on an electricity bill (case 06)', async () => {
  expect(await documentText(FREE('06_electricity_uk_dates.pdf'), 'pdf')).toContain('48,250 kWh')
})

it('[proves jpeg | the free test set] reads the litres on a phone photo of a fuel receipt (case 13)', async () => {
  expect(await documentText(FREE('13_fuel_receipt_photo.jpg'), 'jpeg')).toContain('61.42')
})

it('[proves png | samples written to its standard] reads a faded receipt saved as PNG', async () => {
  expect(await documentText(FIX('samples/receipt.png'), 'png')).toMatch(/61\.42|88\.38/)
})

it('[proves heic | samples written to its standard] reads an iPhone photo of a receipt', async () => {
  expect(await documentText(FIX('pictures/receipt.heic'), 'heic')).toMatch(/61\.42|88\.38/)
})

it('[proves tiff | samples written to its standard] reads a TIFF scan of a receipt', async () => {
  expect(await documentText(FIX('pictures/receipt.tiff'), 'tiff')).toMatch(/61\.42|88\.38/)
})

it('[proves docx | samples written to its standard] reads an invoice written in Word', async () => {
  expect(await documentText(FIX('documents/invoice.docx'), 'docx')).toContain('Welded steel tube 48.3 4,120 kg')
})

it('[proves txt | the free test set] reads an email thread saved as text (case 23)', async () => {
  expect(await documentText(FREE('23_email_thread.txt'), 'txt')).toContain('32.75 t')
})

it('[proves eml | the free test set] reads a saved email (case 22)', async () => {
  expect(await documentText(FREE('22_email_shipment.eml'), 'eml')).toContain('14.2 tonnes')
})

it('[proves xlsx | the free test set] reads a delivery workbook (case 19)', () => {
  expect(sheetCells(FREE('19_deliveries.xlsx'), 'xlsx', 'xlsx', 'DELIVERY_NOTE').length).toBeGreaterThan(5)
})

it('[proves xls | samples written to its standard] reads the same workbook saved as old Excel', () => {
  expect(sheetCells(FIX('samples/deliveries.xls'), 'xls', 'xls', 'DELIVERY_NOTE')).toEqual(
    sheetCells(FREE('19_deliveries.xlsx'), 'xlsx', 'xlsx', 'DELIVERY_NOTE'),
  )
})

it('[proves ods | samples written to its standard] reads the same workbook saved as OpenDocument', () => {
  expect(sheetCells(FIX('samples/deliveries.ods'), 'ods', 'ods', 'DELIVERY_NOTE')).toEqual(
    sheetCells(FREE('19_deliveries.xlsx'), 'xlsx', 'xlsx', 'DELIVERY_NOTE'),
  )
})

it('[proves csv | the free test set] reads a fuel log in CSV (case 20)', () => {
  expect(sheetCells(FREE('20_fuel_log.csv'), 'csv', 'csv', 'FUEL_RECEIPT').length).toBeGreaterThan(5)
})

it('[proves xml | samples written to its standard] reads an ERP export of goods receipts', () => {
  expect(sheetCells(FIX('structured/goods-receipts.xml'), 'xml', 'xml', 'MATERIAL_INTAKE').join(' ')).toContain('4120')
})

it('[proves json | samples written to its standard] reads the same receipts exported as JSON', () => {
  expect(sheetCells(FIX('samples/goods-receipts.json'), 'json', 'json', 'MATERIAL_INTAKE').join(' ')).toContain('4120')
})

it('[proves edi | samples written to its standard] reads an X12 despatch advice', () => {
  expect(sheetCells(FIX('samples/despatch.edi'), 'edi', 'edi', 'DELIVERY_NOTE').join(' ')).toContain('4120')
})

it('[proves dbf | samples written to its standard] reads a dBase fuel log', () => {
  expect(sheetCells(FIX('samples/fuel-log.dbf'), 'dbf', 'dbf', 'FUEL_RECEIPT').join(' ')).toContain('61.42')
})
