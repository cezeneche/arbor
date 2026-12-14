// Layer 1. Which column of a sheet holds which field, and each row's values
// with the cell they came from (refocus 4B.4, 4B.5). Pure.
//
// Code suggests; a person confirms. A heading is matched against the words
// documents print for each field (label-vocabulary.ts, so a sheet and a PDF
// are read by one vocabulary), plus the headings spreadsheets and exports use
// in English, German, French and Dutch, allowing one slip in a long word
// ("Suplier"). A column that matches nothing is kept and shown as "not
// organised yet", never dropped. When the main figure cannot be placed, one
// plain question is asked. A domain is never asked for: the document type
// already says it.

import { DOCUMENT_FIELD_DEFINITIONS } from './field-definitions'
import { FIELD_LABELS } from './label-vocabulary'
import type { SheetLayout } from './sheet-layout'
import type { TableCell } from './table-reader'
import { resolveUnit } from '@/lib/layer2/canonical-measurement'
import { parseDocumentDate } from '@/lib/normalise/date'
import { NUMERIC_FIELDS } from '@/lib/review/review-policy'

/** A column holding a whole period in one cell: "01.03.2026-31.03.2026". */
export const PERIOD = 'period'

export interface ColumnSuggestion {
  column: number
  header: string
  /** The field, or null: not organised yet, kept as written. */
  field: string | null
}

export interface MappingSuggestion {
  columns: ColumnSuggestion[]
  /** One plain question when the main figure cannot be placed; null when sure. */
  question: string | null
}

/** Headings spreadsheets and exports use that documents rarely print. */
const SHEET_WORDS: Record<string, readonly string[]> = {
  supplier_name: ['supplier', 'lieferant', 'fournisseur', 'leverancier', 'vendor'],
  commodity_code: [
    'cn',
    'cn code',
    'commodity code',
    'hs code',
    'tariff code',
    'warennummer',
    'zolltarifnummer',
  ],
  quantity: [
    'qty',
    'quantity',
    'amount',
    'weight',
    'menge',
    'gewicht',
    'anzahl',
    'quantite',
    'poids',
    'hoeveelheid',
  ],
  unit: ['unit', 'units', 'uom', 'einheit', 'unite', 'eenheid'],
  meter_reference: [
    'meter',
    'zahlpunkt',
    'zaehlpunkt',
    'marktlokation',
    'messlokation',
    'compteur',
    'ean',
    'mpan',
    'mprn',
  ],
  total_consumption_kwh: ['consumption', 'usage', 'kwh', 'verbrauch', 'consommation', 'verbruik'],
  [PERIOD]: ['period', 'billing period', 'zeitraum', 'abrechnungszeitraum', 'periode', 'période'],
  purchase_date: ['date', 'datum'],
  delivery_date: ['date', 'datum', 'lieferdatum', 'date received'],
  fuel_type: ['fuel', 'kraftstoff', 'carburant', 'brandstof'],
}

/** The figure each type of sheet is for, and how the question names it. */
const MAIN_FIGURE: Record<string, { field: string; words: string }> = {
  MATERIAL_INTAKE: { field: 'quantity', words: 'the quantity' },
  FUEL_RECEIPT: { field: 'quantity', words: 'the quantity' },
  DELIVERY_NOTE: { field: 'quantity', words: 'the quantity' },
  ELECTRICITY_BILL: { field: 'total_consumption_kwh', words: 'the energy used' },
  GAS_BILL: { field: 'total_consumption_kwh', words: 'the energy used' },
}

/** Lower case, accents folded, punctuation as spaces. */
function norm(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false
  let i = 0
  let j = 0
  let slips = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
      continue
    }
    if (++slips > 1) return false
    if (a.length > b.length) i++
    else if (b.length > a.length) j++
    else {
      i++
      j++
    }
  }
  return slips + (a.length - i) + (b.length - j) <= 1
}

/**
 * How well a heading names a field: 4 exact, 3 ends with it (the specific
 * part of a heading split over rows comes last), 2 contains it, 1 one slip
 * from a word of it, 0 not at all.
 */
function score(header: string, words: readonly string[]): number {
  const h = norm(header)
  const hWords = h.split(' ')
  let best = 0
  for (const raw of words) {
    const w = norm(raw)
    if (!w) continue
    if (h === w) return 4
    if (h.endsWith(` ${w}`)) best = Math.max(best, 3)
    else if (` ${h} `.includes(` ${w} `)) best = Math.max(best, 2)
    else if (!w.includes(' ') && hWords.some(x => oneSlip(x, w))) best = Math.max(best, 1)
  }
  return best
}

/** The fields a sheet of this type can map a column to. */
export function mappableFields(documentType: string): string[] {
  const own = (DOCUMENT_FIELD_DEFINITIONS[documentType] ?? []).map(d => d.name)
  // A unit column and a CN code are common in any sheet of figures.
  const fields = new Set([...own, 'commodity_code', 'unit'])
  // A sheet often gives a period as one cell where a document prints two dates.
  if (own.includes('period_start')) fields.add(PERIOD)
  return [...fields]
}

const isNumberField = (f: string) => NUMERIC_FIELDS.has(f)
const isDateField = (f: string) => /_date$|^period_(start|end)$/.test(f)

export function suggestMapping(documentType: string, layout: SheetLayout): MappingSuggestion {
  const data = layout.rows.filter(r => r.role === 'data')
  const share = (col: number, test: (c: TableCell) => boolean) => {
    const cells = data.map(r => r.cells[col]).filter((c): c is TableCell => Boolean(c?.text.trim()))
    return cells.length ? cells.filter(test).length / cells.length : 0
  }

  // Every (column, field) pair that fits, best first.
  const pairs: { column: number; field: string; score: number }[] = []
  for (const col of layout.columns) {
    for (const field of mappableFields(documentType)) {
      const words = [...(FIELD_LABELS[field]?.labels ?? []), ...(SHEET_WORDS[field] ?? [])]
      const s = score(col.header, words)
      if (s === 0) continue
      // The values must be what the field holds.
      if (isNumberField(field) && share(col.index, c => c.number !== null) < 0.5) continue
      if (isDateField(field) && share(col.index, c => c.date !== null) < 0.5) continue
      pairs.push({ column: col.index, field, score: s })
    }
  }
  pairs.sort((a, b) => b.score - a.score)

  // One field per column and one column per field; a tie is left for the person.
  const byColumn = new Map<number, string>()
  const used = new Set<string>()
  for (const p of pairs) {
    if (byColumn.has(p.column) || used.has(p.field)) continue
    const rival = pairs.find(
      q => q !== p && q.field === p.field && q.score === p.score && !byColumn.has(q.column),
    )
    if (rival) continue
    byColumn.set(p.column, p.field)
    used.add(p.field)
  }

  const main = MAIN_FIGURE[documentType]
  return {
    columns: layout.columns.map(c => ({
      column: c.index,
      header: c.header,
      field: byColumn.get(c.index) ?? null,
    })),
    question: main && !used.has(main.field) ? `Which column holds ${main.words}?` : null,
  }
}

export interface CellValue {
  text: string
  /** Where it came from, as the person would find it: "Deliveries Q1!E5". */
  ref: string
  number?: number
  unit?: string
  /** ISO day. */
  date?: string
}

export interface RowValues {
  row: number
  values: Record<string, CellValue>
  /** Columns that match no field: kept as written, with their place. */
  unorganised: { header: string; text: string; ref: string }[]
  /** The days the row covers: its period column, or its one date. */
  period: { start: string; end: string } | null
}

const UNIT_AFTER = /^[^\d-]*-?\d[\d.,\s']*?\s*([^\d\s.,'].*?)\s*$/

/** A unit written in the cell after its number: "61.42 L", "58.0ltr". */
function unitInCell(text: string): string | null {
  const m = UNIT_AFTER.exec(text.trim())
  return m ? m[1] : null
}

/** A unit a heading names: "QTY LITRES", "Weight (kg)", "QTY_KG". */
function unitInHeader(header: string): string | null {
  for (const word of header.split(/[\s()[\]_/,-]+/).reverse()) {
    if (!word) continue
    const resolved = resolveUnit(word)
    if (resolved?.kind === 'measured') return resolved.unit
  }
  return null
}

function unitSpelling(raw: string): string {
  const resolved = resolveUnit(raw)
  return resolved?.kind === 'measured' ? resolved.unit : raw.trim()
}

/** "01.03.2026-31.03.2026", "1/3/26 to 31/3/26": two days in one cell. */
function readRange(text: string): { start: string; end: string } | null {
  const parts = text.split(/\s*(?:\bto\b|\bbis\b|\bau\b|\btot\b|–|—|\s-\s|(?<=\d)-(?=\d{1,2}[./]))\s*/i)
  if (parts.length !== 2) return null
  const [a, b] = parts.map(p => parseDocumentDate(p))
  if (!a || !b || b < a) return null
  return { start: a.toISOString().slice(0, 10), end: b.toISOString().slice(0, 10) }
}

/** Each data row's values under a confirmed (or suggested) mapping. */
export function rowValues(layout: SheetLayout, mapping: MappingSuggestion): RowValues[] {
  const fieldOf = new Map(mapping.columns.filter(c => c.field).map(c => [c.column, c.field!]))
  const unitColumn = mapping.columns.find(c => c.field === 'unit')?.column
  const data = layout.rows.filter(r => r.role === 'data')

  // The unit most of a figure column states, for its cells that state none.
  const usualUnit = new Map<number, string>()
  for (const [col, field] of fieldOf) {
    if (!isNumberField(field)) continue
    const counts = new Map<string, number>()
    for (const r of data) {
      const cell = r.cells[col]
      const u = cell ? unitInCell(cell.text) : null
      if (u) counts.set(unitSpelling(u), (counts.get(unitSpelling(u)) ?? 0) + 1)
    }
    const top = [...counts].sort((a, b) => b[1] - a[1])[0]
    if (top) usualUnit.set(col, top[0])
  }

  return data.map(r => {
    const ref = (c: TableCell) => `${layout.sheet}!${c.ref}`
    const values: Record<string, CellValue> = {}
    const unorganised: RowValues['unorganised'] = []
    let period: RowValues['period'] = null

    for (const col of layout.columns) {
      const cell = r.cells[col.index]
      if (!cell || !cell.text.trim()) continue
      const field = fieldOf.get(col.index)
      if (!field) {
        unorganised.push({ header: col.header, text: cell.text, ref: ref(cell) })
        continue
      }
      if (field === PERIOD) {
        period = readRange(cell.text)
        values[PERIOD] = { text: cell.text, ref: ref(cell) }
        continue
      }
      const v: CellValue = { text: cell.text, ref: ref(cell) }
      if (cell.date) v.date = cell.date
      if (isNumberField(field) && cell.number !== null) {
        v.number = cell.number
        const unitCell = unitColumn !== undefined ? r.cells[unitColumn] : null
        // The cell, then the unit column, then the rest of the column, then the heading.
        const unit =
          unitInCell(cell.text) ??
          (unitCell?.text.trim() || null) ??
          usualUnit.get(col.index) ??
          unitInHeader(col.header) ??
          null
        if (unit) v.unit = unitSpelling(unit)
      }
      values[field] = v
    }

    if (!period) {
      const day = Object.entries(values).find(([f, v]) => isDateField(f) && v.date)?.[1].date
      if (day) period = { start: day, end: day }
    }
    return { row: r.index, values, unorganised, period }
  })
}
