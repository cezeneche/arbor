// Refocus 4B.4–4B.6, Layer 1: where a spreadsheet's header is, which rows are
// data, totals or repeats, and which column holds which field. Measured on the
// free test set's three spreadsheet files (19, 20 and 21).

import { readFileSync } from 'fs'
import { readTable, type TableSheet } from '../table-reader'
import { findLayout } from '../sheet-layout'
import { suggestMapping, rowValues } from '../column-mapping'

function sheet(file: string, kind: 'xlsx' | 'csv'): TableSheet {
  const r = readTable(new Uint8Array(readFileSync(`eval/arbor_messy/inputs/${file}`)), kind)
  if ('refused' in r) throw new Error(r.refused)
  return r.sheets[0]
}

const deliveries = () => sheet('19_deliveries.xlsx', 'xlsx')
const fuel = () => sheet('20_fuel_log.csv', 'csv')
const meter = () => sheet('21_meter_export_eu.csv', 'csv')

function layoutOf(s: TableSheet) {
  const l = findLayout(s)
  if ('unreadable' in l) throw new Error(l.unreadable)
  return l
}

describe('findLayout', () => {
  it('finds the two header rows under a title, joining merged headings (file 19)', () => {
    const l = layoutOf(deliveries())
    expect(l.headerRows).toEqual([2, 3])
    expect(l.columns.map(c => c.header)).toEqual([
      'Supplier Name',
      'Supplier Code',
      'Goods Description',
      'Goods CN',
      'Weight Amount',
      'Weight Unit',
      'Date received',
    ])
  })

  it('sorts rows into data, totals and blanks, never dropping one without saying why (file 19)', () => {
    const l = layoutOf(deliveries())
    expect(l.rows.filter(r => r.role === 'data').map(r => r.index)).toEqual([4, 5, 8, 9])
    expect(l.rows.filter(r => r.role === 'total').map(r => [r.index, r.why])).toEqual([
      [7, 'A total, not a delivery: "Subtotal tubes".'],
      [11, 'A total, not a delivery: "GRAND TOTAL".'],
    ])
  })

  it('finds a repeated row however it is spelled, and keeps the first (file 20)', () => {
    const l = layoutOf(fuel())
    expect(l.rows.filter(r => r.role === 'data').map(r => r.index)).toEqual([3, 4, 6])
    const repeat = l.rows.find(r => r.role === 'repeated')!
    expect(repeat.index).toBe(5)
    expect(repeat.repeatOf).toBe(4)
    expect(l.rows.filter(r => r.role === 'total').map(r => r.index)).toEqual([8])
  })

  it('reads a file whose first row is its header (file 21)', () => {
    const l = layoutOf(meter())
    expect(l.headerRows).toEqual([0])
    expect(l.rows.filter(r => r.role === 'data')).toHaveLength(2)
  })

  it('says the same layout is the same, and a changed one is not', () => {
    expect(layoutOf(deliveries()).layoutKey).toBe(layoutOf(deliveries()).layoutKey)
    expect(layoutOf(fuel()).layoutKey).not.toBe(layoutOf(meter()).layoutKey)
  })

  it('shows all 9 rows of files 19, 20 and 21, no totals, and the repeated row once', () => {
    const data = [deliveries(), fuel(), meter()].flatMap(s => layoutOf(s).rows.filter(r => r.role === 'data'))
    expect(data).toHaveLength(9)
  })

  it('says plainly when a sheet has no table', () => {
    const empty: TableSheet = { name: 'Notes', hidden: false, rows: [[null], [null]], hiddenRows: [] }
    expect(findLayout(empty)).toEqual({ unreadable: 'This sheet has no table of rows to read.' })
  })
})

describe('suggestMapping', () => {
  it('maps file 19’s columns to a material intake, keeping the code it does not know', () => {
    const m = suggestMapping('MATERIAL_INTAKE', layoutOf(deliveries()))
    expect(m.columns.map(c => c.field)).toEqual([
      'supplier_name',
      null,
      'material_type',
      'commodity_code',
      'quantity',
      'unit',
      'delivery_date',
    ])
    expect(m.question).toBeNull()
  })

  it('maps file 20 despite "Suplier", and leaves the cost for the person', () => {
    const m = suggestMapping('FUEL_RECEIPT', layoutOf(fuel()))
    expect(m.columns.map(c => c.field)).toEqual([
      'purchase_date',
      'supplier_name',
      'fuel_type',
      'quantity',
      null,
    ])
  })

  it('maps file 21’s German headings, with the period read from one cell', () => {
    const m = suggestMapping('ELECTRICITY_BILL', layoutOf(meter()))
    expect(m.columns.map(c => c.field)).toEqual([
      'meter_reference',
      'period',
      'total_consumption_kwh',
      'unit',
    ])
  })

  it('asks one plain question when it cannot tell where the main figure is, never a domain', () => {
    const l = layoutOf(fuel())
    const m = suggestMapping('FUEL_RECEIPT', {
      ...l,
      columns: l.columns.map(c => (c.index === 3 ? { ...c, header: 'Col4' } : c)),
    })
    expect(m.question).toBe('Which column holds the quantity?')
  })
})

describe('rowValues', () => {
  it('reads each row’s values with the cell each came from (4B.4)', () => {
    const l = layoutOf(deliveries())
    const rows = rowValues(l, suggestMapping('MATERIAL_INTAKE', l))
    expect(rows[0].values.quantity).toEqual({
      text: '6.75',
      ref: 'Deliveries Q1!E5',
      number: 6.75,
      unit: 'tonnes',
    })
    expect(rows[0].values.delivery_date).toMatchObject({ ref: 'Deliveries Q1!G5', date: '2026-03-18' })
    expect(rows[3].values.quantity).toMatchObject({ number: 41094, unit: 'lbs' })
    expect(rows[0].unorganised).toEqual([{ header: 'Supplier Code', text: 'S014', ref: 'Deliveries Q1!B5' }])
    expect(rows[0].period).toEqual({ start: '2026-03-18', end: '2026-03-18' })
  })

  it('takes a unit from the cell, or from the rest of the column when a cell has none (file 20)', () => {
    const l = layoutOf(fuel())
    const rows = rowValues(l, suggestMapping('FUEL_RECEIPT', l))
    expect(rows.map(r => [r.values.quantity.number, r.values.quantity.unit])).toEqual([
      [61.42, 'litres'],
      [58, 'litres'],
      [120, 'litres'],
    ])
  })

  it('reads a period range from one cell (file 21)', () => {
    const l = layoutOf(meter())
    const rows = rowValues(l, suggestMapping('ELECTRICITY_BILL', l))
    expect(rows.map(r => r.period)).toEqual([
      { start: '2026-03-01', end: '2026-03-31' },
      { start: '2026-04-01', end: '2026-04-30' },
    ])
    expect(rows[1].values.total_consumption_kwh).toMatchObject({ number: 11.9, unit: 'mwh' })
  })
})
