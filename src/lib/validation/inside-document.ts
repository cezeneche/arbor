// Checks inside one document (refocus 4F.1). Pure: no database, no AI.
import { canonicalUnitIndex, findUnitConflicts } from './unit-integrity'

// Validation only: each result is a flag for a person to look at, never a new
// or corrected figure, and nothing is guessed. A check whose inputs cannot be
// read for sure (an ambiguous number, units that cannot be added) says nothing.
//
// - A table's lines: quantity times price is the amount; the lines add up to
//   the total row, in weight units converted where they differ.
// - A bill's meter readings: present minus previous is the consumption.
// - Every saved figure: within what one document could hold, not negative, and
//   its period running forwards, not years long or still to come.

export type InsideCheck = 'line-amount' | 'lines-total' | 'meter' | 'range' | 'period'

export interface InsideFlag {
  check: InsideCheck
  fieldName: string
  severity: 'WARNING' | 'CRITICAL'
  message: string
}

type Cells = Partial<Record<'description' | 'quantity' | 'unit' | 'unit_price' | 'amount', string>>
export interface TableRead {
  items: Cells[]
  totals?: Cells | null
}

/** A number as printed, or null when it cannot be read for sure. */
export function plainNumber(text: string | undefined): number | null {
  if (!text) return null
  const t = text
    .replace(/[£$€¥]|[A-Za-z]{3}\b/g, '')
    .replace(/\s+/g, '')
    .trim()
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''))
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  return null
}

const KG_PER: Record<string, number> = {
  t: 1000,
  tonne: 1000,
  tonnes: 1000,
  ton: 1000,
  tons: 1000,
  mt: 1000,
  kg: 1,
  kgs: 1,
  kilo: 1,
  kilos: 1,
  g: 0.001,
  lb: 0.45359237,
  lbs: 0.45359237,
}
const kgPer = (unit: string | undefined) => (unit ? KG_PER[unit.trim().toLowerCase()] : undefined)

const near = (a: number, b: number, abs: number) => Math.abs(a - b) <= Math.max(abs, Math.abs(b) * 0.005)
const money = (n: number) => n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const amount = (n: number) =>
  Math.abs(n) >= 1e15 ? String(n) : n.toLocaleString('en-GB', { maximumFractionDigits: 3 })

export function checkTable(table: TableRead): InsideFlag[] {
  const flags: InsideFlag[] = []
  const flag = (check: InsideCheck, message: string) =>
    flags.push({ check, fieldName: 'line_items', severity: 'WARNING', message })

  // Each line: quantity × price = amount.
  const lineAmounts: (number | null)[] = table.items.map((item, i) => {
    const q = plainNumber(item.quantity)
    const p = plainNumber(item.unit_price)
    const a = plainNumber(item.amount)
    if (q !== null && p !== null && a !== null && !near(q * p, a, 0.01)) {
      flag(
        'line-amount',
        `Line ${i + 1}: ${item.quantity} × ${item.unit_price} is ${money(q * p)}, but the line says ${item.amount}.`,
      )
    }
    return a ?? (q !== null && p !== null ? q * p : null)
  })

  const totals = table.totals
  if (!totals) return flags

  // The weights add up to the total, converted where units differ.
  const totalQty = plainNumber(totals.quantity)
  const totalPer = kgPer(totals.unit)
  if (totalQty !== null && totalPer !== undefined) {
    const kgs = table.items.map(item => {
      const q = plainNumber(item.quantity)
      const per = kgPer(item.unit ?? totals.unit)
      return q === null || per === undefined ? null : q * per
    })
    if (kgs.every(k => k !== null)) {
      const sum = (kgs as number[]).reduce((s, k) => s + k, 0) / totalPer
      if (!near(sum, totalQty, 0.001)) {
        flag(
          'lines-total',
          `The lines add up to ${amount(sum)} ${totals.unit}, but the total says ${totals.quantity} ${totals.unit}.`,
        )
      }
    }
  }

  // The amounts add up to the total amount.
  const totalAmount = plainNumber(totals.amount)
  if (totalAmount !== null && lineAmounts.length > 0 && lineAmounts.every(a => a !== null)) {
    const sum = (lineAmounts as number[]).reduce((s, a) => s + a, 0)
    if (!near(sum, totalAmount, 0.01)) {
      flag('lines-total', `The lines add up to ${money(sum)}, but the total says ${totals.amount}.`)
    }
  }
  return flags
}

// Previous and present readings, then what was used, in the two ways bills
// print them: a table row ("1,104,320 A | 1,152,570 A | 48,250 kWh") or a
// sentence ("45,118 (A) to 51,330 (A) = 6,212 m3").
const N = '(\\d[\\d,]*(?:\\.\\d+)?)'
const READ_MARK = '\\s*(?:\\(?[AEae]\\)?)?'
const READINGS = [
  new RegExp(
    `${N}${READ_MARK}[\\s|]+${N}${READ_MARK}[\\s|]+(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*(kwh|m3|m³)\\b`,
    'i',
  ),
  new RegExp(
    `${N}${READ_MARK}\\s*(?:to|-|–)\\s*${N}${READ_MARK}\\s*=\\s*(-?\\d[\\d,]*(?:\\.\\d+)?)\\s*(kwh|m3|m³)\\b`,
    'i',
  ),
]

/** A row of a bill's readings: previous, present, then what was used. */
export function checkMeterRows(lines: readonly string[]): InsideFlag[] {
  const flags: InsideFlag[] = []
  for (const line of lines) {
    const m = READINGS.map(re => re.exec(line)).find(Boolean)
    if (!m) continue
    const [previous, present, used] = [plainNumber(m[1]), plainNumber(m[2]), plainNumber(m[3])]
    if (previous === null || present === null || used === null) continue
    if (near(present - previous, used, 0.5)) continue
    const unit = /kwh/i.test(m[4]) ? 'kWh' : 'm3'
    flags.push({
      check: 'meter',
      fieldName: unit === 'kWh' ? 'total_consumption_kwh' : 'total_consumption_m3',
      severity: 'WARNING',
      message: `The readings ${m[1]} to ${m[2]} give ${amount(present - previous)} ${unit}, but the bill says ${m[3]} ${unit}.`,
    })
  }
  return flags
}

export interface SavedFigure {
  fieldName: string
  /** In the stored unit (refocus: SI base, energy in MJ). */
  value: number
  unit: string
  originalValue: number | null
  originalUnit: string | null
  periodStart: Date
  periodEnd: Date
}

/** Far beyond what one document could hold, in the stored unit. */
const MOST_IN_ONE_DOCUMENT: Record<string, number> = {
  mj: 3.6e9, // a billion kWh
  kg: 1e9, // a million tonnes
  m3: 1e8,
}
const DAY = 24 * 3600 * 1000
const onDay = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function checkValues(figures: readonly SavedFigure[], today: Date): InsideFlag[] {
  const flags: InsideFlag[] = []
  for (const f of figures) {
    const most = MOST_IN_ONE_DOCUMENT[f.unit.toLowerCase()]
    if (most === undefined) continue
    const shown = `${amount(f.originalValue ?? f.value)} ${f.originalUnit ?? f.unit}`
    if (f.value < 0) {
      flags.push({
        check: 'range',
        fieldName: f.fieldName,
        severity: 'CRITICAL',
        message: `${f.fieldName} is ${shown}. A quantity cannot be negative.`,
      })
    } else if (f.value > most) {
      flags.push({
        check: 'range',
        fieldName: f.fieldName,
        severity: 'CRITICAL',
        message: `${f.fieldName} is ${shown}, far more than any one document could hold. Check it against the document.`,
      })
    } else if (f.value === 0) {
      flags.push({
        check: 'range',
        fieldName: f.fieldName,
        severity: 'WARNING',
        message: `${f.fieldName} is 0. Check it is not missing.`,
      })
    }
  }

  // Periods: one flag per problem, on the first figure that has it.
  const said = new Set<string>()
  const period = (f: SavedFigure, severity: InsideFlag['severity'], message: string) => {
    if (said.has(message)) return
    said.add(message)
    flags.push({ check: 'period', fieldName: f.fieldName, severity, message })
  }
  for (const f of figures) {
    const { periodStart: start, periodEnd: end } = f
    if (end < start) {
      period(f, 'CRITICAL', `The period ends (${onDay(end)}) before it starts (${onDay(start)}).`)
      continue
    }
    if (end.getTime() > today.getTime() + 31 * DAY) {
      period(f, 'WARNING', `The period ends on ${onDay(end)}, which is still to come.`)
    }
    const days = Math.round((end.getTime() - start.getTime()) / DAY)
    if (days > 400) {
      period(f, 'WARNING', `The period runs for ${days} days. One document usually covers a year or less.`)
    }
  }
  return flags
}

export interface PlannedInsideFlag {
  dataRecordId: string
  flagType: 'INTERNAL_INCONSISTENCY' | 'DATE_INVALID' | 'UNIT_INCONSISTENCY'
  severity: InsideFlag['severity']
  message: string
}

/**
 * The flags a saved document's records carry: its figures checked as saved
 * (a person may have changed them in review), and what the reading found,
 * each on the figure it is about, or the document's first figure.
 */
export function planInsideFlags(
  records: readonly (SavedFigure & { id: string; domain?: string })[],
  fromReading: readonly InsideFlag[],
  today: Date,
): PlannedInsideFlag[] {
  if (records.length === 0) return []
  const out: PlannedInsideFlag[] = []
  const typeOf = (f: InsideFlag) => (f.check === 'period' ? 'DATE_INVALID' : 'INTERNAL_INCONSISTENCY')
  for (const r of records) {
    for (const f of checkValues([r], today).filter(f => f.check === 'range')) {
      out.push({ dataRecordId: r.id, flagType: typeOf(f), severity: f.severity, message: f.message })
    }
  }
  // Stored in a unit its kind is not kept in: it got past the writer's conversion.
  const unitConflicts = findUnitConflicts(
    records.flatMap(r =>
      r.domain ? [{ id: r.id, domain: r.domain, fieldName: r.fieldName, unit: r.unit }] : [],
    ),
    canonicalUnitIndex(),
  )
  for (const c of unitConflicts) {
    out.push({
      dataRecordId: c.recordId,
      flagType: 'UNIT_INCONSISTENCY',
      severity: 'WARNING',
      message: `${c.fieldName} is stored in ${c.unit}, but this kind of figure is kept in ${c.expected}.`,
    })
  }
  const about = (fieldName: string) => (records.find(r => r.fieldName === fieldName) ?? records[0]).id
  for (const f of checkValues(records, today).filter(f => f.check === 'period')) {
    out.push({
      dataRecordId: about(f.fieldName),
      flagType: typeOf(f),
      severity: f.severity,
      message: f.message,
    })
  }
  for (const f of fromReading) {
    out.push({
      dataRecordId: about(f.fieldName),
      flagType: typeOf(f),
      severity: f.severity,
      message: f.message,
    })
  }
  return out
}
