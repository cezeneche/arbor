// Layer 1. Reads spreadsheets (.xlsx, .xls, .ods) and CSV files cell by cell,
// exactly (refocus 4B.3). Pure: bytes in, cells out, nothing stored.
//
// Nothing in the file is run: a formula is read by the result the file stored
// and marked as one, and links to other files are never followed. Nothing is
// cut off without saying so: a file over a limit is refused in plain words.
// Numbers and dates are read with Arbor's own readers, so a sheet and a PDF are
// read by one set of rules, and a reading the file does not settle is marked
// to be asked about rather than guessed.

import * as XLSX from 'xlsx'
import { couldBeRead, parseNumericValue } from '@/lib/parse-numeric'
import { parseDocumentDate } from '@/lib/normalise/date'
import { readStructured } from './structured-reader'
import { readLegacy } from './legacy-readers'

export type TableKind = 'xlsx' | 'xls' | 'ods' | 'csv' | 'xml' | 'json' | 'fixed' | 'edi' | 'dbf'

export interface TableCell {
  /** A1-style reference, as the person sees it in their spreadsheet. */
  ref: string
  /** Zero-based row and column. */
  row: number
  col: number
  /** The cell as the sheet shows it. */
  text: string
  number: number | null
  /** ISO day, when the cell is a date. */
  date: string | null
  /** The value is a formula's stored result; the formula was not run. */
  formula?: true
  /** The value belongs to a merged area that starts in another cell. */
  merged?: true
  /** Why this reading needs a person: the file does not settle it. */
  ambiguous?: string
}

export interface TableSheet {
  name: string
  hidden: boolean
  rows: (TableCell | null)[][]
  /** Zero-based rows the sheet hides. Read, and marked, never dropped. */
  hiddenRows: number[]
}

export type TableReading = { sheets: TableSheet[]; notes: string[] } | { refused: string }

export const TABLE_LIMITS = {
  /** Total unpacked size of a workbook's contents. */
  unpackedBytes: 200 * 1024 * 1024,
  sheets: 50,
  rows: 50_000,
  columns: 500,
}

const refuse = (refused: string): TableReading => ({ refused })

/**
 * The unpacked size a zip-based workbook declares, from its central directory,
 * read before anything is unpacked. Null when there is no readable directory.
 */
/** What a zip says it unpacks to, from its directory, before it is unpacked. */
export function declaredUnpackedSize(b: Uint8Array): number | null {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) {
    if (view.getUint32(i, true) !== 0x06054b50) continue
    const entries = view.getUint16(i + 10, true)
    let at = view.getUint32(i + 16, true)
    let total = 0
    for (let e = 0; e < entries; e++) {
      if (at + 46 > b.length || view.getUint32(at, true) !== 0x02014b50) return null
      total += view.getUint32(at + 24, true)
      at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    }
    return total
  }
  return null
}

const SLASHED_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/

function dayOf(year: number, month: number, day: number): string | null {
  const y = year < 100 ? 2000 + year : year
  const d = new Date(Date.UTC(y, month - 1, day))
  return d.getUTCFullYear() === y && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? d.toISOString().slice(0, 10)
    : null
}

/**
 * Dates written as text, settled column by column. A part above 12 settles the
 * order for its own cell; a cell whose parts could go either way follows its
 * column, and is asked about when the column holds both orders. With nothing to
 * go on, a date is read as the UK writes it.
 */
function readTextDates(cells: TableCell[]): void {
  const parts = cells.map(c => SLASHED_DATE.exec(c.text))
  const dayFirst = parts.some(p => p && Number(p[1]) > 12)
  const monthFirst = parts.some(p => p && Number(p[2]) > 12)
  cells.forEach((c, i) => {
    const p = parts[i]
    if (!p) {
      if (c.number === null) {
        const d = parseDocumentDate(c.text)
        if (d) c.date = d.toISOString().slice(0, 10)
      }
      return
    }
    const [a, b, y] = [Number(p[1]), Number(p[2]), Number(p[3])]
    if (a > 12) c.date = dayOf(y, b, a)
    else if (b > 12) c.date = dayOf(y, a, b)
    else if (monthFirst && !dayFirst) c.date = dayOf(y, a, b)
    else {
      c.date = dayOf(y, b, a)
      if (monthFirst && dayFirst && a !== b) {
        c.ambiguous = `date: this column writes days first and months first, so ${c.text} could be either`
      }
    }
    // A date is not also a number.
    if (c.date) c.number = null
  })
}

function readTextNumber(c: TableCell, decimal: '.' | ','): void {
  if (c.date) return
  c.number = parseNumericValue(c.text, { decimal })
  const both = couldBeRead(c.text, { foreign: decimal === ',' })
  if (c.number !== null && both) {
    c.ambiguous = `number: ${c.text} could be ${both[0]} or ${both[1]}`
  }
}

/** Reads each text cell's number or date, column by column, with Arbor's own readers. */
export function finish(sheet: TableSheet, decimal: '.' | ','): TableSheet {
  const width = Math.max(0, ...sheet.rows.map(r => r.length))
  for (let col = 0; col < width; col++) {
    const text = sheet.rows
      .map(r => r[col])
      .filter((c): c is TableCell => !!c && c.number === null && !c.date)
    readTextDates(text)
    for (const c of text) readTextNumber(c, decimal)
  }
  return sheet
}

function overLimit(rows: number, columns: number, name: string): string | null {
  if (rows > TABLE_LIMITS.rows) {
    return `The sheet "${name}" has more than ${TABLE_LIMITS.rows.toLocaleString('en-GB')} rows. Split it into smaller files and upload those.`
  }
  if (columns > TABLE_LIMITS.columns) {
    return `The sheet "${name}" has more than ${TABLE_LIMITS.columns} columns. Remove the columns you do not need and upload it again.`
  }
  return null
}

function readWorkbook(b: Uint8Array, kind: 'xlsx' | 'xls' | 'ods'): TableReading {
  if (kind !== 'xls') {
    const size = declaredUnpackedSize(b)
    if (size === null)
      return refuse('This file is damaged or is not a spreadsheet. Save it again and upload that.')
    if (size > TABLE_LIMITS.unpackedBytes) {
      return refuse(
        `This file unpacks to more than ${TABLE_LIMITS.unpackedBytes / 1024 / 1024} MB, far more than a spreadsheet of figures needs. Save the sheets you need in a new file and upload that.`,
      )
    }
  }

  let wb: XLSX.WorkBook
  try {
    // cellStyles reads row properties, which is where a hidden row is recorded.
    wb = XLSX.read(b, {
      type: 'array',
      cellFormula: true,
      cellDates: false,
      cellNF: true,
      cellText: true,
      cellStyles: true,
      WTF: false,
    })
  } catch {
    return refuse('This file is damaged or is not a spreadsheet. Save it again and upload that.')
  }
  if (wb.SheetNames.length > TABLE_LIMITS.sheets) {
    return refuse(
      `This workbook has more than ${TABLE_LIMITS.sheets} sheets. Save the ones you need in a new file.`,
    )
  }
  const date1904 = Boolean(wb.Workbook?.WBProps?.date1904)

  const sheets: TableSheet[] = []
  const notes: string[] = []
  for (const [index, name] of wb.SheetNames.entries()) {
    const ws = wb.Sheets[name]
    const hidden = Boolean(wb.Workbook?.Sheets?.[index]?.Hidden)
    const sheet: TableSheet = { name, hidden, rows: [], hiddenRows: [] }
    if (!ws?.['!ref']) {
      sheets.push(sheet)
      continue
    }
    const range = XLSX.utils.decode_range(ws['!ref'])
    const limit = overLimit(range.e.r + 1, range.e.c + 1, name)
    if (limit) return refuse(limit)
    if (hidden)
      notes.push(`The sheet "${name}" is hidden in the workbook. It was read, and is marked as hidden.`)

    for (let r = 0; r <= range.e.r; r++) {
      const row: (TableCell | null)[] = []
      for (let c = 0; c <= range.e.c; c++) {
        const ref = XLSX.utils.encode_cell({ r, c })
        const x = ws[ref] as XLSX.CellObject | undefined
        if (!x || x.v === undefined || x.v === null || x.v === '') {
          row.push(null)
          continue
        }
        const cell: TableCell = {
          ref,
          row: r,
          col: c,
          text: String(x.w ?? x.v).trim(),
          number: null,
          date: null,
        }
        if (x.f) cell.formula = true
        if (x.t === 'n') {
          if (x.z && XLSX.SSF.is_date(String(x.z))) {
            const d = XLSX.SSF.parse_date_code(x.v as number, { date1904 })
            cell.date = d ? dayOf(d.y, d.m, d.d) : null
          } else {
            cell.number = x.v as number
          }
        } else if (x.t === 'd' && x.v instanceof Date) {
          cell.date = x.v.toISOString().slice(0, 10)
        }
        row.push(cell)
      }
      sheet.rows.push(row)
    }

    for (const m of ws['!merges'] ?? []) {
      const top = sheet.rows[m.s.r]?.[m.s.c]
      if (!top) continue
      for (let r = m.s.r; r <= m.e.r; r++) {
        for (let c = m.s.c; c <= m.e.c; c++) {
          if (r === m.s.r && c === m.s.c) continue
          sheet.rows[r][c] = { ...top, ref: XLSX.utils.encode_cell({ r, c }), row: r, col: c, merged: true }
        }
      }
    }
    sheet.hiddenRows = (ws['!rows'] ?? []).flatMap((info, r) => (info?.hidden ? [r] : []))
    sheets.push(finish(sheet, '.'))
  }
  return { sheets, notes }
}

/** UTF-8 when the bytes are valid UTF-8, otherwise the Windows code page most older software writes. */
function decode(b: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(b)
  }
}

const SEPARATORS = [',', ';', '\t', '|'] as const

/** RFC 4180: quoted fields may hold the separator, quotes (doubled) and line breaks. */
function splitCsv(text: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === sep) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/** The separator that splits the most lines into the same number of columns. */
function separatorOf(text: string): string {
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter(l => l.trim())
    .slice(0, 50)
  let best: string = ','
  let bestScore = -1
  for (const sep of SEPARATORS) {
    const tally = new Map<number, number>()
    for (const l of lines) {
      const n = l.split(sep).length
      if (n > 1) tally.set(n, (tally.get(n) ?? 0) + 1)
    }
    const score = Math.max(0, ...tally.values())
    if (score > bestScore) [best, bestScore] = [sep, score]
  }
  return best
}

function readCsv(b: Uint8Array): TableReading {
  const text = decode(b)
  const sep = separatorOf(text)
  const grid = splitCsv(text, sep)
  const limit = overLimit(grid.length, Math.max(0, ...grid.map(r => r.length)), 'CSV')
  if (limit) return refuse(limit)
  // A semicolon-separated file writes decimals with a comma: that is why it
  // uses semicolons.
  const decimal: '.' | ',' = sep === ';' && /\d,\d/.test(text) ? ',' : '.'
  const sheet: TableSheet = {
    name: 'CSV',
    hidden: false,
    hiddenRows: [],
    rows: grid.map((r, row) =>
      r.map((raw, col) => {
        const value = raw.trim()
        return value === ''
          ? null
          : {
              ref: XLSX.utils.encode_cell({ r: row, c: col }),
              row,
              col,
              text: value,
              number: null,
              date: null,
            }
      }),
    ),
  }
  return { sheets: [finish(sheet, decimal)], notes: [] }
}

export function readTable(bytes: Uint8Array, kind: TableKind): TableReading {
  if (kind === 'csv') return readCsv(bytes)
  if (kind === 'xml' || kind === 'json') return readStructured(bytes, kind)
  if (kind === 'fixed' || kind === 'edi' || kind === 'dbf') return readLegacy(bytes, kind)
  return readWorkbook(bytes, kind)
}
