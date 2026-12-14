// Layer 1. Where a sheet's table is: its header rows, its columns, and what
// each row below is (refocus 4B.5, 4B.6). Pure: cells in, layout out.
//
// Spreadsheets people keep by hand put a title above the table, split a
// heading over two rows with merged cells, leave blank rows, and add subtotals
// and a grand total. Every row below the header is given a role: data, a total
// (shown, never saved: it would count its rows twice), a repeat of an earlier
// row (shown, saved once unless the person says otherwise) or blank. Nothing
// is dropped without a reason a person can read.

import type { TableCell, TableSheet } from './table-reader'

export interface SheetColumn {
  index: number
  /** The column's letter, as the person sees it. */
  letter: string
  /** The heading, with a heading split over rows joined: "Weight Amount". */
  header: string
}

export type RowRole = 'data' | 'total' | 'repeated' | 'blank'

export interface SheetRow {
  /** Zero-based row in the sheet. */
  index: number
  role: RowRole
  cells: (TableCell | null)[]
  /** For a repeat: the row it repeats. */
  repeatOf?: number
  /** Why a row is not saved as data, in plain words. */
  why?: string
}

export interface SheetLayout {
  sheet: string
  headerRows: number[]
  columns: SheetColumn[]
  rows: SheetRow[]
  /** The same headings in the same order give the same key: one saved mapping per layout. */
  layoutKey: string
}

const TOTAL =
  /\b(?:sub\s*-?\s*totals?|grand\s+totals?|totals?|sum|gesamt|summe|zwischensumme|totaal|totale|somme)\b/i
const MAX_HEADER_ROWS = 3

const filled = (c: TableCell | null | undefined): c is TableCell => Boolean(c && c.text.trim())
const isValue = (c: TableCell | null | undefined) => filled(c) && (c.number !== null || c.date !== null)

/** A title or a heading merged across the whole row: every filled cell says the same thing. */
function isTitle(row: (TableCell | null)[]): boolean {
  const texts = row.filter(filled).map(c => c.text.trim())
  return texts.length > 0 && new Set(texts).size === 1
}

function letter(index: number): string {
  let s = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  }
  return s
}

/**
 * The first row that reads as data: two or more filled cells, at least one a
 * number or a date, with a heading row of text above it.
 */
function firstDataRow(rows: (TableCell | null)[][]): number {
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (row.filter(filled).length < 2 || !row.some(isValue)) continue
    const above = rows[i - 1]
    if (above.filter(filled).length >= 2 && !above.some(isValue)) return i
  }
  return -1
}

export function findLayout(sheet: TableSheet): SheetLayout | { unreadable: string } {
  const rows = sheet.rows
  const first = firstDataRow(rows)
  if (first < 0) return { unreadable: 'This sheet has no table of rows to read.' }

  // The heading rows: the text rows straight above the data, not a title.
  const headerRows: number[] = []
  for (let i = first - 1; i >= 0 && headerRows.length < MAX_HEADER_ROWS; i--) {
    const row = rows[i]
    if (row.filter(filled).length < 2 || row.some(isValue) || isTitle(row)) break
    headerRows.unshift(i)
  }

  const width = Math.max(...headerRows.map(i => rows[i].length), ...rows.slice(first).map(r => r.length))
  const columns: SheetColumn[] = []
  for (let col = 0; col < width; col++) {
    const parts: string[] = []
    for (const h of headerRows) {
      const text = rows[h][col]?.text.trim()
      if (text && parts[parts.length - 1] !== text) parts.push(text)
    }
    const hasData = rows.slice(first).some(r => filled(r[col]))
    if (parts.length === 0 && !hasData) continue
    columns.push({ index: col, letter: letter(col), header: parts.join(' ') })
  }

  // Repeats are judged on what was read, not how it was written: the same
  // dates and the same numbers, in the same columns, as an earlier row.
  const seen = new Map<string, number>()
  const out: SheetRow[] = []
  for (let i = first; i < rows.length; i++) {
    const cells = rows[i]
    if (cells.filter(filled).length === 0) {
      out.push({ index: i, role: 'blank', cells })
      continue
    }
    // A total row says so and leaves most columns empty; a full row that
    // merely mentions the word (a supplier called TotalEnergies) is data.
    const total = cells.find(c => filled(c) && c.number === null && c.date === null && TOTAL.test(c.text))
    if (total && cells.filter(filled).length < columns.length - 1) {
      out.push({ index: i, role: 'total', cells, why: `A total, not a delivery: "${total.text.trim()}".` })
      continue
    }
    const read = columns
      .map(c => cells[c.index])
      .map(c => (c?.date ? `d${c.date}` : c?.number != null ? `n${c.number}` : ''))
    const key = read.join('|')
    const values = read.filter(Boolean).length
    const earlier = values >= 2 ? seen.get(key) : undefined
    if (earlier !== undefined) {
      out.push({
        index: i,
        role: 'repeated',
        cells,
        repeatOf: earlier,
        why: `The same dates and figures as row ${earlier + 1}. Saved once, unless you say it is another one.`,
      })
      continue
    }
    if (values >= 2) seen.set(key, i)
    out.push({ index: i, role: 'data', cells })
  }

  const normal = (h: string) => h.toLowerCase().replace(/\s+/g, ' ').trim()
  return {
    sheet: sheet.name,
    headerRows,
    columns,
    rows: out,
    layoutKey: columns.map(c => normal(c.header)).join('|'),
  }
}
