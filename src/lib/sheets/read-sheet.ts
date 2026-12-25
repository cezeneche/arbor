// Layer 1. A spreadsheet or CSV file as arbor shows it for review: each
// sheet's columns with a few sample values, the suggested mapping and how many
// rows are data, totals, repeats or blank; and, for a confirmed mapping, each
// row's values with their cells (refocus 4B.4–4B.6). Pure: bytes in.

import { readTable, type TableKind } from '@/lib/extraction/table-reader'
import { findLayout, type SheetLayout } from '@/lib/extraction/sheet-layout'
import {
  rowValues,
  suggestMapping,
  type MappingSuggestion,
  type RowValues,
} from '@/lib/extraction/column-mapping'
import { MIME } from '@/lib/upload/file-kinds'
import { looksFixedWidth } from '@/lib/extraction/legacy-readers'

const TABLE_KINDS: Record<string, TableKind> = {
  [MIME.xlsx]: 'xlsx',
  [MIME.xls]: 'xls',
  [MIME.ods]: 'ods',
  [MIME.csv]: 'csv',
  [MIME.xml]: 'xml',
  [MIME.json]: 'json',
  [MIME.edi]: 'edi',
  [MIME.dbf]: 'dbf',
}

/** The table kind of a stored file's type, or null when it is not a table. */
export function tableKindOf(mime: string): TableKind | null {
  return TABLE_KINDS[mime] ?? null
}

/**
 * The table kind of a stored file, from its type and, for plain text, its
 * contents: a text file is a table only when it is fixed-width (4B.12).
 */
export function tableKindOfFile(mime: string, bytes: Uint8Array): TableKind | null {
  if (mime === MIME.txt) return looksFixedWidth(new TextDecoder('utf-8').decode(bytes)) ? 'fixed' : null
  return tableKindOf(mime)
}

export interface SheetSummary {
  name: string
  hidden: boolean
  layoutKey: string
  columns: { index: number; letter: string; header: string; sample: string[] }[]
  suggestion: MappingSuggestion
  counts: { data: number; total: number; repeated: number; blank: number }
  /** The columns are the ones this organisation confirmed for this layout before (4B.5). */
  remembered?: true
}

const SAMPLES = 3

export function readSheets(
  bytes: Uint8Array,
  kind: TableKind,
  documentType: string,
): { sheets: SheetSummary[]; notes: string[] } | { unreadable: string } {
  const table = readTable(bytes, kind)
  if ('refused' in table) return { unreadable: table.refused }
  const sheets: SheetSummary[] = []
  for (const sheet of table.sheets) {
    const layout = findLayout(sheet)
    if ('unreadable' in layout) continue
    const data = layout.rows.filter(r => r.role === 'data')
    const count = (role: string) => layout.rows.filter(r => r.role === role).length
    sheets.push({
      name: sheet.name,
      hidden: sheet.hidden,
      layoutKey: layout.layoutKey,
      columns: layout.columns.map(c => ({
        ...c,
        sample: data
          .map(r => r.cells[c.index]?.text.trim() ?? '')
          .filter(Boolean)
          .slice(0, SAMPLES),
      })),
      suggestion: suggestMapping(documentType, layout),
      counts: {
        data: data.length,
        total: count('total'),
        repeated: count('repeated'),
        blank: count('blank'),
      },
    })
  }
  if (sheets.length === 0) return { unreadable: 'No sheet in this file has a table of rows to read.' }
  return { sheets, notes: table.notes }
}

export interface SkippedRow {
  row: number
  role: 'total' | 'repeated'
  why: string
}

/** A confirmed mapping: one field (or none) per column. */
export type ConfirmedMapping = Pick<MappingSuggestion, 'columns'>

/**
 * Each row a mapping would save, and each row it would not with the reason.
 * `keepRepeats` are rows the person said are not repeats after all.
 */
export function sheetRowsFor(
  bytes: Uint8Array,
  kind: TableKind,
  sheetName: string,
  mapping: ConfirmedMapping,
  keepRepeats: readonly number[] = [],
): { layout: SheetLayout; rows: RowValues[]; skipped: SkippedRow[] } | { unreadable: string } {
  const table = readTable(bytes, kind)
  if ('refused' in table) return { unreadable: table.refused }
  const sheet = table.sheets.find(s => s.name === sheetName)
  if (!sheet) return { unreadable: `This file has no sheet called "${sheetName}".` }
  const found = findLayout(sheet)
  if ('unreadable' in found) return found
  const keep = new Set(keepRepeats)
  const layout: SheetLayout = {
    ...found,
    rows: found.rows.map(r => (r.role === 'repeated' && keep.has(r.index) ? { ...r, role: 'data' } : r)),
  }
  const skipped: SkippedRow[] = layout.rows
    .filter(r => r.role === 'total' || r.role === 'repeated')
    .map(r => ({ row: r.index, role: r.role as SkippedRow['role'], why: r.why ?? '' }))
  return { layout, rows: rowValues(layout, { columns: mapping.columns, question: null }), skipped }
}
