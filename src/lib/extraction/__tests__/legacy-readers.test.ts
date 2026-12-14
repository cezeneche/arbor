// Refocus 4B.12: legacy exports as rows, each value with its place:
//   - fixed-width text: line and columns;
//   - EDI (X12, EDIFACT): segment and element;
//   - dBase (DBF): record and field.
// No real sample has been supplied yet (O2), so these formats are tested on
// samples written to their standards and are listed as "not yet tested" on a
// real file: they are not claimed (rule 13).

import { readTable } from '../table-reader'
import { looksFixedWidth } from '../legacy-readers'
import { readSheets, sheetRowsFor } from '@/lib/sheets/read-sheet'
import { planSheetRows } from '@/lib/layer2/sheet-save'

const enc = (s: string) => new TextEncoder().encode(s)

const FIXED = [
  'DATE       SUPPLIER              FUEL      QTY LITRES',
  '05/04/2026 GULF HILLTOP          DIESEL         61.42',
  '09/04/2026 GULF HILLTOP          DIESEL         58.00',
  '14/04/2026 GULF HILLTOP SERVICES HVO           120.00',
].join('\n')

describe('fixed-width text', () => {
  it('is told apart from ordinary text', () => {
    expect(looksFixedWidth(FIXED)).toBe(true)
    expect(looksFixedWidth('Hi Sam,\nThe delivery came on Tuesday.\nThanks,\nAlex')).toBe(false)
  })

  it('reads columns from the gaps every line shares, each value with its line and columns', () => {
    const t = readTable(enc(FIXED), 'fixed')
    if ('refused' in t) throw new Error(t.refused)
    const [sheet] = t.sheets
    expect(sheet.rows[0].map(c => c?.text)).toEqual(['DATE', 'SUPPLIER', 'FUEL', 'QTY LITRES'])
    expect(sheet.rows[3][1]).toMatchObject({ text: 'GULF HILLTOP SERVICES', ref: 'line 4, columns 12-32' })
    expect(sheet.rows[1][3]).toMatchObject({ number: 61.42 })
  })

  it('maps and saves as a fuel log', () => {
    const read = readSheets(enc(FIXED), 'fixed', 'FUEL_RECEIPT')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const s = read.sheets[0]
    const rows = sheetRowsFor(enc(FIXED), 'fixed', s.name, s.suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { planned } = planSheetRows({
      documentType: 'FUEL_RECEIPT',
      documentId: 'd',
      sheet: s.name,
      rows: rows.rows,
    })
    expect(planned.map(p => [p.records[0].value, p.records[0].unit])).toEqual([
      [61.42, 'litres'],
      [58, 'litres'],
      [120, 'litres'],
    ])
    expect(planned[0].records[0].sourceText).toBe('Text!line 2, columns 49-53: 61.42')
  })
})

// An EDIFACT despatch advice with two lines, as a trading partner sends it.
const EDIFACT = [
  "UNA:+.? '",
  "UNB+UNOC:3+SUPPLIER:14+BUYER:14+260414:0930+1'",
  "UNH+1+DESADV:D:96A:UN'",
  "BGM+351+DN-1101+9'",
  "DTM+137:20260414:102'",
  "NAD+SU+++Borusan Mannesmann'",
  "LIN+1++73063077:HS'",
  "IMD+F++:::Welded tube 48.3'",
  "QTY+12:4120:KGM'",
  "LIN+2++72142000:HS'",
  "IMD+F++:::Rebar B500C'",
  "QTY+12:18.64:TNE'",
  "UNT+12+1'",
  "UNZ+1+1'",
].join('')

// The same in X12 (an 856), with ~ ending segments and * between elements.
const X12 =
  'ISA*00*          *00*          *ZZ*SUPPLIER       *ZZ*BUYER          *260414*0930*U*00401*000000001*0*P*>~' +
  'GS*SH*SUPPLIER*BUYER*20260414*0930*1*X*004010~ST*856*0001~BSN*00*DN-1101*20260414*0930~' +
  'LIN**HS*73063077~SN1**4120*KG~PID*F****Welded tube 48.3~' +
  'LIN**HS*72142000~SN1**18640*KG~PID*F****Rebar B500C~' +
  'CTT*2~SE*10*0001~GE*1*1~IEA*1*000000001~'

describe('EDI', () => {
  it('reads an EDIFACT despatch advice as one row per line, each value with its segment and element', () => {
    const t = readTable(enc(EDIFACT), 'edi')
    if ('refused' in t) throw new Error(t.refused)
    const [sheet] = t.sheets
    expect(sheet.name).toBe('EDI')
    expect(sheet.rows).toHaveLength(3)
    const header = sheet.rows[0].map(c => c?.text)
    const qty = header.indexOf('Quantity')
    expect(qty).toBeGreaterThanOrEqual(0)
    expect(sheet.rows[1][qty]).toMatchObject({
      text: '4120',
      number: 4120,
      ref: 'QTY in line 1, element 1.2',
    })
    expect(sheet.rows[2][header.indexOf('Unit')]!.text).toBe('TNE')
    expect(sheet.rows[1][header.indexOf('Commodity code')]!.text).toBe('73063077')
  })

  it('reads an X12 856 the same way, from the separators its ISA declares', () => {
    const t = readTable(enc(X12), 'edi')
    if ('refused' in t) throw new Error(t.refused)
    const [sheet] = t.sheets
    const header = sheet.rows[0].map(c => c?.text)
    expect(sheet.rows).toHaveLength(3)
    expect(sheet.rows[2][header.indexOf('Quantity')]).toMatchObject({ number: 18640 })
    expect(sheet.rows[1][header.indexOf('Description')]!.text).toBe('Welded tube 48.3')
  })

  it('maps an EDIFACT despatch advice as a delivery note and saves its lines in their units', () => {
    const read = readSheets(enc(EDIFACT), 'edi', 'MATERIAL_INTAKE')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const s = read.sheets[0]
    const rows = sheetRowsFor(enc(EDIFACT), 'edi', s.name, s.suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { planned } = planSheetRows({
      documentType: 'MATERIAL_INTAKE',
      documentId: 'd',
      sheet: s.name,
      rows: rows.rows,
    })
    expect(planned.map(p => [p.records[0].value, p.records[0].unit])).toEqual([
      [4120, 'kg'],
      [18.64, 'tonnes'],
    ])
  })

  it('refuses an interchange it cannot find the separators of', () => {
    expect(readTable(enc('ISA*00~'), 'edi')).toEqual({
      refused: 'This EDI file is not complete, so it cannot be read.',
    })
  })
})

function dbf(
  fields: [string, 'C' | 'N' | 'D' | 'L', number, number][],
  records: string[][],
  deleted: number[] = [],
) {
  const headerLength = 32 + fields.length * 32 + 1
  const recordLength = 1 + fields.reduce((n, f) => n + f[2], 0)
  const b = new Uint8Array(headerLength + records.length * recordLength + 1)
  b[0] = 0x03
  b[1] = 126
  b[2] = 4
  b[3] = 14
  new DataView(b.buffer).setUint32(4, records.length, true)
  new DataView(b.buffer).setUint16(8, headerLength, true)
  new DataView(b.buffer).setUint16(10, recordLength, true)
  fields.forEach(([name, type, length, decimals], i) => {
    const at = 32 + i * 32
    b.set(new TextEncoder().encode(name), at)
    b[at + 11] = type.charCodeAt(0)
    b[at + 16] = length
    b[at + 17] = decimals
  })
  b[32 + fields.length * 32] = 0x0d
  records.forEach((values, r) => {
    let at = headerLength + r * recordLength
    b[at++] = deleted.includes(r) ? 0x2a : 0x20
    values.forEach((v, i) => {
      const width = fields[i][2]
      const text = fields[i][1] === 'N' ? v.padStart(width) : v.padEnd(width)
      b.set(new TextEncoder().encode(text.slice(0, width)), at)
      at += width
    })
  })
  b[b.length - 1] = 0x1a
  return b
}

describe('dBase (DBF)', () => {
  const file = dbf(
    [
      ['RECEIVED', 'D', 8, 0],
      ['SUPPLIER', 'C', 20, 0],
      ['QTY_KG', 'N', 10, 2],
      ['CHECKED', 'L', 1, 0],
    ],
    [
      ['20260318', 'Borusan Mannesmann', '6750.00', 'T'],
      ['20260402', 'Borusan Mannesmann', '4120.00', 'F'],
      ['20260322', 'Icdas Celik', '18640.00', 'T'],
    ],
    [1],
  )

  it('reads each record and field, leaving out a deleted record and saying so', () => {
    const t = readTable(file, 'dbf')
    if ('refused' in t) throw new Error(t.refused)
    const [sheet] = t.sheets
    expect(sheet.rows[0].map(c => c?.text)).toEqual(['RECEIVED', 'SUPPLIER', 'QTY KG', 'CHECKED'])
    expect(sheet.rows).toHaveLength(3)
    expect(sheet.rows[1][0]).toMatchObject({ date: '2026-03-18', ref: 'record 1, field RECEIVED' })
    expect(sheet.rows[2][2]).toMatchObject({ number: 18640, ref: 'record 3, field QTY_KG' })
    expect(sheet.rows[1][3]!.text).toBe('Yes')
    expect(t.notes).toEqual(['1 record marked deleted in the file was left out.'])
  })

  it('maps and saves, with the unit taken from the field name', () => {
    const read = readSheets(file, 'dbf', 'MATERIAL_INTAKE')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const s = read.sheets[0]
    const rows = sheetRowsFor(file, 'dbf', s.name, s.suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { planned } = planSheetRows({
      documentType: 'MATERIAL_INTAKE',
      documentId: 'd',
      sheet: s.name,
      rows: rows.rows,
    })
    expect(planned.map(p => [p.records[0].value, p.records[0].unit, p.records[0].sourceText])).toEqual([
      [6750, 'kg', 'DBF!record 1, field QTY_KG: 6750.00'],
      [18640, 'kg', 'DBF!record 3, field QTY_KG: 18640.00'],
    ])
  })

  it('refuses a file whose records run past its end', () => {
    expect(readTable(file.slice(0, 200), 'dbf')).toEqual({
      refused: 'This dBase file is cut short, so it cannot be read.',
    })
  })
})
