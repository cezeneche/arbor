// Refocus 4B.4–4B.8: a sheet's rows as what arbor saves. Each data row is one
// event with its facts and figures; every value names its sheet and cell, in
// the source text the audit entry covers; and nothing from a sheet a company
// made itself is Verified (owner decision O4, 13 December 2026).

import { readFileSync } from 'fs'
import { readSheets, sheetRowsFor } from '../read-sheet'
import { planSheetRows } from '@/lib/layer2/sheet-save'

const bytes = (f: string) => new Uint8Array(readFileSync(`eval/arbor_messy/inputs/${f}`))

function plan(file: string, kind: 'xlsx' | 'csv', documentType: string) {
  const read = readSheets(bytes(file), kind, documentType)
  if ('unreadable' in read) throw new Error(read.unreadable)
  const sheet = read.sheets[0]
  const rows = sheetRowsFor(bytes(file), kind, sheet.name, sheet.suggestion)
  if ('unreadable' in rows) throw new Error(rows.unreadable)
  return {
    sheet,
    rows,
    ...planSheetRows({ documentType, documentId: 'doc-1', sheet: sheet.name, rows: rows.rows }),
  }
}

describe('readSheets', () => {
  it('summarises each sheet: its columns with samples, the suggestion and the row counts', () => {
    const read = readSheets(bytes('19_deliveries.xlsx'), 'xlsx', 'MATERIAL_INTAKE')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const s = read.sheets[0]
    expect(s.name).toBe('Deliveries Q1')
    expect(s.counts).toEqual({ data: 4, total: 2, repeated: 0, blank: 2 })
    expect(s.columns[0]).toMatchObject({
      letter: 'A',
      header: 'Supplier Name',
      sample: ['Borusan Mannesmann', 'BORUSAN MANNESMANN BORU SAN.', 'Icdas Celik'],
    })
    expect(s.suggestion.columns[4].field).toBe('quantity')
  })

  it('refuses a file with no table in plain words', () => {
    const csv = new TextEncoder().encode('just some words\nand more words\n')
    expect(readSheets(csv, 'csv', 'FUEL_RECEIPT')).toEqual({
      unreadable: 'No sheet in this file has a table of rows to read.',
    })
  })
})

describe('planSheetRows', () => {
  it('makes each of file 19’s four deliveries an event with its figure, all Declared', () => {
    const { planned, problems } = plan('19_deliveries.xlsx', 'xlsx', 'MATERIAL_INTAKE')
    expect(problems).toEqual([])
    expect(planned).toHaveLength(4)
    expect(planned[0].event).toMatchObject({
      kind: 'SPREADSHEET_ROW',
      identity: 'row:doc-1|Deliveries Q1|4',
      lineIndex: 4,
    })
    expect(planned[0].records).toEqual([
      expect.objectContaining({
        fieldName: 'quantity',
        value: 6.75,
        unit: 'tonnes',
        domain: 'MATERIALS',
        trustTier: 'B',
        sourceText: 'Deliveries Q1!E5: 6.75',
      }),
    ])
    expect(planned.flatMap(p => p.records.map(r => r.trustTier)).every(t => t === 'B')).toBe(true)
    expect(planned.flatMap(p => p.facts.map(f => f.trustTier)).every(t => t === 'B')).toBe(true)
  })

  it('keeps every other value as a fact with its cell, including the column nothing matched', () => {
    const { planned } = plan('19_deliveries.xlsx', 'xlsx', 'MATERIAL_INTAKE')
    const facts = Object.fromEntries(planned[0].facts.map(f => [f.name, f]))
    expect(facts.supplier_name).toMatchObject({
      value: { type: 'TEXT', text: 'Borusan Mannesmann' },
      sourceText: 'Deliveries Q1!A5: Borusan Mannesmann',
      sourceRef: { sheet: 'Deliveries Q1', cell: 'A5' },
    })
    expect(facts.commodity_code.value).toEqual({ type: 'CODE', text: '73063077' })
    expect(facts.delivery_date.value).toEqual({ type: 'DATE', date: new Date('2026-03-18T00:00:00Z') })
    expect(facts.unorganised_supplier_code).toMatchObject({ value: { type: 'TEXT', text: 'S014' } })
  })

  it('saves file 20’s three fuel rows, with each row’s day as its period', () => {
    const { planned } = plan('20_fuel_log.csv', 'csv', 'FUEL_RECEIPT')
    expect(
      planned.map(p => [
        p.records[0].value,
        p.records[0].unit,
        p.records[0].periodStart.toISOString().slice(0, 10),
      ]),
    ).toEqual([
      [61.42, 'litres', '2026-04-05'],
      [58, 'litres', '2026-04-09'],
      [120, 'litres', '2026-04-14'],
    ])
  })

  it('saves file 21’s two meter periods as energy used', () => {
    const { planned } = plan('21_meter_export_eu.csv', 'csv', 'ELECTRICITY_BILL')
    expect(planned.map(p => [p.records[0].fieldName, p.records[0].value, p.records[0].unit])).toEqual([
      ['total_consumption_kwh', 12480.5, 'kwh'],
      ['total_consumption_kwh', 11.9, 'mwh'],
    ])
    expect(planned[1].event.periodStart?.toISOString().slice(0, 10)).toBe('2026-04-01')
  })

  it('holds back a row whose figure has no date, without blocking the rest', () => {
    const csv = new TextEncoder().encode(
      'Date,Fuel,Qty\n05/04/2026,Diesel,10 L\n,Diesel,12 L\n07/04/2026,Diesel,14 L\n',
    )
    const read = readSheets(csv, 'csv', 'FUEL_RECEIPT')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const rows = sheetRowsFor(csv, 'csv', read.sheets[0].name, read.sheets[0].suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { planned, problems } = planSheetRows({
      documentType: 'FUEL_RECEIPT',
      documentId: 'd',
      sheet: read.sheets[0].name,
      rows: rows.rows,
    })
    expect(planned).toHaveLength(2)
    expect(problems).toEqual([
      { row: 2, why: 'No date on this row, so its figures cannot be filed under a period.' },
    ])
  })

  it('holds back a figure in a unit arbor does not know, saying which', () => {
    const csv = new TextEncoder().encode('Date,Fuel,Qty\n05/04/2026,Diesel,10 jerrycans\n')
    const read = readSheets(csv, 'csv', 'FUEL_RECEIPT')
    if ('unreadable' in read) throw new Error(read.unreadable)
    const rows = sheetRowsFor(csv, 'csv', read.sheets[0].name, read.sheets[0].suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const { problems } = planSheetRows({
      documentType: 'FUEL_RECEIPT',
      documentId: 'd',
      sheet: read.sheets[0].name,
      rows: rows.rows,
    })
    expect(problems[0].why).toMatch(/jerrycans/)
  })
})
