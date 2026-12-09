import { readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import { readTable, TABLE_LIMITS, type TableReading, type TableSheet } from '../table-reader'

// Refocus 4B.3: spreadsheets and CSV files read cell by cell, exactly. Nothing
// is run, nothing is cut off without saying so, and a reading the file does not
// settle (a date or a decimal separator) is marked to be asked about.

const input = (name: string) => new Uint8Array(readFileSync(`eval/arbor_messy/inputs/${name}`))
const sheets = (r: TableReading) => {
  if ('refused' in r) throw new Error(r.refused)
  return r.sheets
}
const cell = (s: TableSheet, ref: string) => s.rows.flat().find(c => c?.ref === ref) ?? null
const workbook = (
  build: (wb: XLSX.WorkBook) => void,
  opts: XLSX.WritingOptions = { type: 'array', bookType: 'xlsx' },
) => {
  const wb = XLSX.utils.book_new()
  build(wb)
  return new Uint8Array(XLSX.write(wb, opts))
}

describe('file 19, a delivery workbook', () => {
  const [s] = sheets(readTable(input('19_deliveries.xlsx'), 'xlsx'))

  it('reads every cell with its place, as the sheet shows it', () => {
    expect(s.name).toBe('Deliveries Q1')
    expect(cell(s, 'A5')).toMatchObject({ row: 4, col: 0, text: 'Borusan Mannesmann' })
    expect(cell(s, 'E5')).toMatchObject({ number: 6.75 })
    expect(cell(s, 'D5')).toMatchObject({ text: '73063077' })
  })

  it('reads a number stored as text', () => {
    expect(cell(s, 'E9')).toMatchObject({ text: '18,640', number: 18640 })
  })

  it('reads mixed date writing, settling each by the others in its column', () => {
    expect(cell(s, 'G5')?.date).toBe('2026-03-18')
    expect(cell(s, 'G6')?.date).toBe('2026-04-02')
    expect(cell(s, 'G9')?.date).toBe('2026-03-22')
    expect(cell(s, 'G10')?.date).toBe('2026-03-29')
  })
})

describe('file 20, a fuel log in CSV', () => {
  const [s] = sheets(readTable(input('20_fuel_log.csv'), 'csv'))

  it('reads quoted cells, blank rows and a total row as they are', () => {
    expect(cell(s, 'A1')?.text).toBe('Midland Precision fuel log')
    expect(cell(s, 'E5')?.text).toBe('£83.46')
    expect(cell(s, 'A9')?.text).toBe('TOTAL')
  })

  it('keeps the unit printed in a cell and reads the number beside it', () => {
    expect(cell(s, 'D4')).toMatchObject({ text: '61.42 L', number: 61.42 })
  })
})

describe('file 21, a European meter export', () => {
  const [s] = sheets(readTable(input('21_meter_export_eu.csv'), 'csv'))

  it('reads a Windows-1252 file with semicolons and decimal commas', () => {
    expect(cell(s, 'A1')?.text).toBe('Zählpunkt')
    expect(cell(s, 'C2')).toMatchObject({ text: '12.480,50', number: 12480.5 })
    expect(cell(s, 'C3')).toMatchObject({ text: '11,9', number: 11.9 })
  })
})

describe('what a workbook holds besides values', () => {
  it('reads a formula by its stored result and marks it, never running it', () => {
    const bytes = workbook(wb => {
      const ws = XLSX.utils.aoa_to_sheet([[2, 3, null]])
      ws.C1 = { t: 'n', v: 5, f: 'A1+B1+WEBSERVICE("http://x")' }
      XLSX.utils.book_append_sheet(wb, ws, 'S')
    })
    expect(cell(sheets(readTable(bytes, 'xlsx'))[0], 'C1')).toMatchObject({ number: 5, formula: true })
  })

  it('reads dates under both Excel date systems', () => {
    for (const date1904 of [false, true]) {
      const bytes = workbook(wb => {
        wb.Workbook = { WBProps: { date1904 } }
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.aoa_to_sheet([[new Date(Date.UTC(2026, 2, 31))]], {
            cellDates: true,
            dateNF: 'yyyy-mm-dd',
          }),
          'S',
        )
      })
      expect(cell(sheets(readTable(bytes, 'xlsx'))[0], 'A1')?.date).toBe('2026-03-31')
    }
  })

  it('marks merged cells, hidden sheets and hidden rows rather than dropping them', () => {
    const bytes = workbook(wb => {
      const ws = XLSX.utils.aoa_to_sheet([
        ['Supplier', null],
        ['Acme', 1],
        ['Old row', 2],
      ])
      ws['!merges'] = [XLSX.utils.decode_range('A1:B1')]
      ws['!rows'] = [{}, {}, { hidden: true }]
      XLSX.utils.book_append_sheet(wb, ws, 'Shown')
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['secret', 9]]), 'Hidden')
      wb.Workbook = {
        Sheets: [
          { name: 'Shown', Hidden: 0 },
          { name: 'Hidden', Hidden: 1 },
        ],
      }
    })
    const [shown, hidden] = sheets(readTable(bytes, 'xlsx'))
    expect(cell(shown, 'B1')).toMatchObject({ text: 'Supplier', merged: true })
    expect(shown.hiddenRows).toEqual([2])
    expect(hidden).toMatchObject({ name: 'Hidden', hidden: true })
  })

  it('reads an old .xls workbook', () => {
    const bytes = workbook(
      wb => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['kWh', 1200]]), 'S'),
      { type: 'array', bookType: 'biff8' },
    )
    expect(cell(sheets(readTable(bytes, 'xls'))[0], 'B1')?.number).toBe(1200)
  })
})

describe('what the file does not settle is asked about', () => {
  it('marks a date that reads both ways when its column holds both conventions', () => {
    const csv = new TextEncoder().encode('Date,Qty\n18/03/2026,1\n03/29/2026,2\n05/04/2026,3\n')
    const [s] = sheets(readTable(csv, 'csv'))
    expect(cell(s, 'A4')?.ambiguous).toMatch(/date/)
    expect(cell(s, 'A2')?.ambiguous).toBeUndefined()
  })

  it('marks a lone separator before three digits in a file written with decimal commas', () => {
    const csv = new TextEncoder().encode('Menge;Einheit\n1,250;t\n2,5;t\n')
    const [s] = sheets(readTable(csv, 'csv'))
    expect(cell(s, 'A2')?.ambiguous).toMatch(/number/)
  })
})

describe('limits, refused quickly and cleanly', () => {
  it('refuses a zip bomb before unpacking it', () => {
    const name = new TextEncoder().encode('xl/worksheets/sheet1.xml')
    const header = new Uint8Array(46)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint32(20, 1000, true) // compressed
    view.setUint32(24, 4_000_000_000, true) // uncompressed
    view.setUint16(28, name.length, true)
    const end = new Uint8Array(22)
    const endView = new DataView(end.buffer)
    endView.setUint32(0, 0x06054b50, true)
    endView.setUint16(10, 1, true)
    endView.setUint32(12, header.length + name.length, true)
    endView.setUint32(16, 4, true)
    const bomb = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...header, ...name, ...end])
    const started = Date.now()
    const result = readTable(bomb, 'xlsx')
    expect(result).toEqual({ refused: expect.stringMatching(/unpacks to more than/) })
    expect(Date.now() - started).toBeLessThan(500)
  })

  it('refuses a sheet over the row limit instead of cutting it short', () => {
    const csv = new TextEncoder().encode('a\n' + '1\n'.repeat(TABLE_LIMITS.rows + 1))
    expect(readTable(csv, 'csv')).toEqual({ refused: expect.stringMatching(/more than .* rows/) })
  })

  it('refuses a file that is not what it was taken for', () => {
    expect(readTable(new Uint8Array([1, 2, 3]), 'xlsx')).toHaveProperty('refused')
  })
})
