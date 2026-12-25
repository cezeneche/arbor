// Refocus 4B.9: XML and JSON exports, read safely and turned into rows and
// columns, so the same mapping, preview and save as spreadsheets apply, with
// each value's place given as its path in the file (4B.4).
//
// Done when: an XXE file and a billion-laughs file are refused cleanly, and a
// real XML export maps and saves with its paths.

import { readFileSync } from 'fs'
import { readTable } from '../table-reader'
import { readSheets, sheetRowsFor } from '@/lib/sheets/read-sheet'
import { planSheetRows } from '@/lib/layer2/sheet-save'
import { STRUCTURED_LIMITS } from '../structured-reader'

const enc = (s: string) => new TextEncoder().encode(s)
const receipts = () => new Uint8Array(readFileSync(`${__dirname}/fixtures/structured/goods-receipts.xml`))

describe('refused cleanly, before anything is parsed', () => {
  it('an XXE file, which would read a file from the server', () => {
    const xxe = `<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><r><a>&x;</a><a>1</a></r>`
    expect(readTable(enc(xxe), 'xml')).toEqual({
      refused:
        'This file declares its own entities (a DOCTYPE). arbor does not read those, for safety. Export it again without one.',
    })
  })

  it('a billion-laughs file, which would expand to gigabytes', () => {
    const laughs = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><lolz>&lol2;</lolz>`
    expect('refused' in readTable(enc(laughs), 'xml')).toBe(true)
  })

  it('nesting deeper than the limit', () => {
    const deep = '<a>'.repeat(STRUCTURED_LIMITS.depth + 1) + '1' + '</a>'.repeat(STRUCTURED_LIMITS.depth + 1)
    expect(readTable(enc(deep), 'xml')).toEqual({
      refused: `This file nests deeper than ${STRUCTURED_LIMITS.depth} levels. Export it flatter and upload it again.`,
    })
    const deepJson = '['.repeat(STRUCTURED_LIMITS.depth + 1) + ']'.repeat(STRUCTURED_LIMITS.depth + 1)
    expect('refused' in readTable(enc(deepJson), 'json')).toBe(true)
  })

  it('a file over the size limit', () => {
    const big = new Uint8Array(STRUCTURED_LIMITS.bytes + 1).fill(32)
    expect(readTable(big, 'json')).toEqual({
      refused: `This file is larger than ${STRUCTURED_LIMITS.bytes / 1024 / 1024} MB. Split it into smaller files and upload those.`,
    })
  })

  it('JSON that is not whole', () => {
    expect(readTable(enc('[{"a": 1}, {"a": '), 'json')).toEqual({
      refused: 'This file is not complete JSON, so it cannot be read.',
    })
  })

  it('a file with no repeating records', () => {
    expect(readTable(enc('{"name": "only one thing"}'), 'json')).toEqual({
      refused: 'This file has no list of records to read as rows.',
    })
  })
})

describe('a real XML export', () => {
  it('reads each record as a row, with its path as each value’s place', () => {
    const t = readTable(receipts(), 'xml')
    if ('refused' in t) throw new Error(t.refused)
    const [sheet] = t.sheets
    expect(sheet.name).toBe('XML')
    expect(sheet.rows[0].map(c => c?.text)).toEqual([
      'Delivery Note',
      'Delivery Date',
      'Supplier Name',
      'Supplier Code',
      'Material',
      'Quantity',
      'Quantity Unit',
      'Id',
    ])
    expect(sheet.rows).toHaveLength(4)
    const qty = sheet.rows[1][5]!
    expect(qty).toMatchObject({ ref: '/GoodsReceipts/Receipt[1]/Quantity', text: '4120', number: 4120 })
    expect(sheet.rows[2][2]!.text).toBe('Icdas Celik & Co')
  })

  it('maps and saves with its paths', () => {
    const read = readSheets(receipts(), 'xml', 'MATERIAL_INTAKE')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const s = read.sheets[0]
    expect(s.suggestion.columns.map(c => c.field)).toEqual([
      'delivery_note_reference',
      'delivery_date',
      'supplier_name',
      null,
      'material_type',
      'quantity',
      'unit',
      null,
    ])
    const rows = sheetRowsFor(receipts(), 'xml', s.name, s.suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { planned, problems } = planSheetRows({
      documentType: 'MATERIAL_INTAKE',
      documentId: 'd',
      sheet: s.name,
      rows: rows.rows,
    })
    expect(problems).toEqual([])
    expect(planned.map(p => [p.records[0].value, p.records[0].unit, p.records[0].sourceText])).toEqual([
      [4120, 'kg', 'XML!/GoodsReceipts/Receipt[1]/Quantity: 4120'],
      [18.64, 'tonnes', 'XML!/GoodsReceipts/Receipt[2]/Quantity: 18.64'],
      [6750, 'kg', 'XML!/GoodsReceipts/Receipt[3]/Quantity: 6750'],
    ])
    const note = planned[0].facts.find(f => f.name === 'delivery_note_reference')!
    expect(note.sourceRef).toEqual({ sheet: 'XML', cell: '/GoodsReceipts/Receipt[1]/DeliveryNote' })
  })
})

describe('JSON', () => {
  it('reads a list of objects, nested or not, with each value’s path', () => {
    const json = JSON.stringify({
      export: {
        fuel: [
          { date: '2026-04-05', supplier: 'Gulf Hilltop', fuel: 'Diesel', qty: '61.42 L' },
          { date: '2026-04-09', supplier: 'Gulf Hilltop', fuel: 'Diesel', qty: '58 L' },
        ],
      },
    })
    const t = readTable(enc(json), 'json')
    if ('refused' in t) throw new Error(t.refused)
    expect(t.sheets[0].rows[1][3]).toMatchObject({ ref: '/export/fuel[1]/qty', number: 61.42 })
    const read = readSheets(enc(json), 'json', 'FUEL_RECEIPT')
    if ('unreadable' in read) throw new Error(read.unreadable)
    expect(read.sheets[0].suggestion.columns.map(c => c.field)).toEqual([
      'purchase_date',
      'supplier_name',
      'fuel_type',
      'quantity',
    ])
  })
})
