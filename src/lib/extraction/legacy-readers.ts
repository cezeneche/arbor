// Layer 1. Legacy exports as rows and columns (refocus 4B.12). Pure.
//
// Three formats old systems still produce, each read by arbor's own code
// (4B.1): fixed-width text, EDI (X12 and EDIFACT) and dBase (DBF). Each becomes
// a table, so the same mapping, preview and save as spreadsheets apply, and
// every value keeps its place in the format's own terms (4B.4):
//   - fixed-width text: "line 4, columns 12-32";
//   - EDI: "QTY in line 1, element 1.2";
//   - DBF: "record 3, field QTY_KG".
// No real sample of any of them has been supplied yet (O2): they are tested on
// samples written to their standards and not claimed until a real file passes.

import { TABLE_LIMITS, finish, type TableCell, type TableReading, type TableSheet } from './table-reader'

const refuse = (refused: string): TableReading => ({ refused })

function cell(text: string, row: number, col: number, ref: string): TableCell {
  return { ref, row, col, text, number: null, date: null }
}

/** One table from a header and rows of (text, place); null where a row has no value. */
function table(
  name: string,
  header: string[],
  rows: ({ text: string; ref: string } | null)[][],
  notes: string[] = [],
): TableReading {
  if (rows.length > TABLE_LIMITS.rows) {
    return refuse(
      `This file has more than ${TABLE_LIMITS.rows.toLocaleString('en-GB')} rows. Split it into smaller files and upload those.`,
    )
  }
  if (header.length > TABLE_LIMITS.columns) {
    return refuse(`This file has more than ${TABLE_LIMITS.columns} columns.`)
  }
  const sheet: TableSheet = {
    name,
    hidden: false,
    hiddenRows: [],
    rows: [
      header.map((h, col) => cell(h, 0, col, `column ${col + 1}`)),
      ...rows.map((r, i) => r.map((v, col) => (v && v.text !== '' ? cell(v.text, i + 1, col, v.ref) : null))),
    ],
  }
  return { sheets: [finish(sheet, '.')], notes }
}

// ── Fixed-width text ──────────────────────────────────────────────────────

/** A header's labels: words separated by two or more spaces, with where each starts. */
function labels(header: string): { text: string; start: number }[] {
  return [...header.matchAll(/\S+(?: \S+)*/g)].map(m => ({ text: m[0], start: m.index! }))
}

/**
 * The columns: each header label's start, moved left past any data value that
 * starts before it (a right-aligned number wider than its label).
 */
function fixedColumns(lines: string[]): { start: number; end: number; header: string }[] | null {
  const [header, ...data] = lines
  const found = labels(header)
  if (found.length < 2) return null
  const blankAt = (p: number) => data.every(l => p >= l.length || l[p] === ' ')
  const starts = found.map(f => f.start)
  for (let k = 1; k < starts.length; k++) {
    while (starts[k] > starts[k - 1] + 1 && !blankAt(starts[k] - 1)) starts[k]--
    if (!blankAt(starts[k] - 1)) return null
  }
  const width = Math.max(...lines.map(l => l.length))
  return starts.map((start, k) => ({
    start,
    end: (starts[k + 1] ?? width + 1) - 1,
    header: found[k].text,
  }))
}

function textLines(text: string): string[] {
  return text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .map(l => l.replace(/\t/g, '    ').replace(/\s+$/, ''))
    .filter(l => l.trim() !== '')
}

/** Whether a text file is a fixed-width table: a header of labels, and lines that keep to its columns. */
export function looksFixedWidth(text: string): boolean {
  const lines = textLines(text)
  if (lines.length < 3) return false
  const longest = Math.max(...lines.map(l => l.length))
  if (lines.slice(1).filter(l => l.length >= longest * 0.6).length < (lines.length - 1) * 0.8) return false
  const columns = fixedColumns(lines)
  return columns !== null && columns.length >= 2 && labels(lines[0]).every(l => l.text.length <= 40)
}

function readFixedWidth(bytes: Uint8Array): TableReading {
  const lines = textLines(new TextDecoder('utf-8').decode(bytes))
  const columns = lines.length >= 2 ? fixedColumns(lines) : null
  if (!columns) return refuse('This text file has no columns that every line keeps to.')
  const rows = lines.slice(1).map((line, i) =>
    columns.map(c => {
      const raw = line.slice(c.start, c.end + 1)
      const text = raw.trim()
      if (!text) return null
      const from = c.start + raw.indexOf(text)
      return { text, ref: `line ${i + 2}, columns ${from + 1}-${from + text.length}` }
    }),
  )
  return table(
    'Text',
    columns.map(c => c.header),
    rows,
  )
}

// ── EDI (X12, EDIFACT) ────────────────────────────────────────────────────

interface Separators {
  element: string
  component: string
  segment: string
  release: string | null
}

function ediSeparators(text: string): Separators | null {
  if (text.startsWith('UNA')) {
    if (text.length < 9) return null
    return {
      component: text[3],
      element: text[4],
      release: text[6] === ' ' ? null : text[6],
      segment: text[8],
    }
  }
  if (text.startsWith('UNB')) return { component: ':', element: '+', release: '?', segment: "'" }
  if (text.startsWith('ISA')) {
    const element = text[3]
    let seen = 0
    for (let i = 3; i < text.length; i++) {
      if (text[i] !== element) continue
      if (++seen === 16) {
        const component = text[i + 1]
        const segment = text[i + 2]
        return component && segment ? { element, component, segment, release: null } : null
      }
    }
  }
  return null
}

/** Splits on a separator, keeping any character after the release character. */
function split(s: string, sep: string, release: string | null): string[] {
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (release && s[i] === release && i + 1 < s.length) {
      cur += s[++i]
      continue
    }
    if (s[i] === sep) {
      out.push(cur)
      cur = ''
    } else cur += s[i]
  }
  out.push(cur)
  return out
}

const LINE_SEGMENTS = new Set(['LIN', 'IT1', 'PO1'])
const TRAILERS = new Set(['UNS', 'CNT', 'UNT', 'UNZ', 'CTT', 'SE', 'GE', 'IEA', 'TDS'])
const ENVELOPE = new Set(['UNA', 'UNB', 'UNH', 'ISA', 'GS', 'ST'])

const PARTY: Record<string, string> = {
  SU: 'Supplier',
  BY: 'Buyer',
  ST: 'Delivered to',
  DP: 'Delivered to',
  SE: 'Supplier',
  SF: 'Shipped from',
}

/** A plain name for the elements partners use most; the rest are named by their place. */
function elementName(tag: string, e: number, c: number, elements: string[][]): string | null {
  const first = (i: number) => elements[i]?.[0] ?? ''
  switch (tag) {
    case 'LIN':
      // EDIFACT LIN+n++id:qualifier; X12 LIN*n*qualifier*id.
      if (elements.length > 3 && e === 3 && c === 1)
        return elements[3][1] === 'HS' ? 'Commodity code' : 'Item number'
      if (e === 3 && c === 1 && first(2) === 'HS') return 'Commodity code'
      if (e === 3 && c === 1) return 'Item number'
      return null
    case 'IMD':
      return e === 3 && c === 4 ? 'Description' : null
    case 'PID':
      return e === 5 ? 'Description' : null
    case 'QTY':
      return e === 1 && c === 2 ? 'Quantity' : e === 1 && c === 3 ? 'Unit' : null
    case 'SN1':
    case 'PO1':
    case 'IT1':
      return e === 2 ? 'Quantity' : e === 3 ? 'Unit' : e === 4 ? 'Price' : e === 7 ? 'Item number' : null
    case 'DTM':
      return e === 1 && c === 2 ? 'Date' : null
    case 'BGM':
      return e === 2 ? 'Document number' : null
    case 'BSN':
      return e === 2 ? 'Document number' : e === 3 ? 'Date' : null
    case 'BIG':
      return e === 1 ? 'Date' : e === 2 ? 'Document number' : null
    case 'NAD':
      return e === 4 && c === 1 ? (PARTY[first(1)] ?? null) : null
    case 'N1':
      return e === 2 ? (PARTY[first(1)] ?? null) : null
    case 'MOA':
      return e === 1 && c === 2 ? 'Amount' : null
    case 'PRI':
      return e === 1 && c === 2 ? 'Price' : null
    default:
      return null
  }
}

function readEdi(bytes: Uint8Array): TableReading {
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '').trim()
  const sep = ediSeparators(text)
  const incomplete = refuse('This EDI file is not complete, so it cannot be read.')
  if (!sep) return incomplete
  const body = text.startsWith('UNA') ? text.slice(9) : text
  const segments = split(body, sep.segment, sep.release)
    .map(s => s.replace(/^[\r\n]+/, ''))
    .filter(s => s.trim() !== '')
    .map(s => split(s, sep.element, sep.release).map(e => split(e, sep.component, sep.release)))
  if (segments.length < 3) return incomplete

  // The document's own segments (before the first line) belong to every row.
  type Value = { name: string; text: string; ref: string }
  const header: Value[] = []
  const lines: Value[][] = []
  for (const seg of segments) {
    const tag = seg[0][0]
    if (ENVELOPE.has(tag)) continue
    if (TRAILERS.has(tag) && lines.length > 0) break
    if (LINE_SEGMENTS.has(tag)) lines.push([])
    const into = lines.length ? lines[lines.length - 1] : header
    const where = lines.length ? `${tag} in line ${lines.length}` : tag
    seg.slice(1).forEach((components, ei) =>
      components.forEach((v, ci) => {
        const value = v.trim()
        if (!value) return
        const e = ei + 1
        const c = ci + 1
        const name = elementName(tag, e, c, seg) ?? `${tag} ${e}.${c}`
        into.push({ name, text: value, ref: `${where}, element ${e}.${c}` })
      }),
    )
  }
  if (lines.length === 0) return refuse('This EDI file has no lines to read as rows.')

  const names: string[] = []
  const rows = lines.map(line => {
    const byName = new Map<string, Value>()
    for (const v of [...header, ...line]) {
      let name = v.name
      for (let n = 2; byName.has(name); n++) name = `${v.name} ${n}`
      byName.set(name, v)
      if (!names.includes(name)) names.push(name)
    }
    return byName
  })
  return table(
    'EDI',
    names,
    rows.map(r => names.map(n => r.get(n) ?? null)),
  )
}

// ── dBase (DBF) ───────────────────────────────────────────────────────────

function readDbf(b: Uint8Array): TableReading {
  const cut = refuse('This dBase file is cut short, so it cannot be read.')
  if (b.length < 33) return cut
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const count = view.getUint32(4, true)
  const headerLength = view.getUint16(8, true)
  const recordLength = view.getUint16(10, true)
  if (headerLength + count * recordLength > b.length) return cut
  // A header can claim billions of records of length zero (refocus 5.6): the
  // count is checked against the row limit before a single record is read.
  if (count > TABLE_LIMITS.rows) {
    return refuse(
      `This file has more than ${TABLE_LIMITS.rows.toLocaleString('en-GB')} rows. Split it into smaller files and upload them one by one.`,
    )
  }

  const decoder = new TextDecoder('windows-1252')
  const fields: { name: string; type: string; length: number }[] = []
  for (let at = 32; at + 32 <= headerLength && b[at] !== 0x0d; at += 32) {
    const name = decoder
      .decode(b.subarray(at, at + 11))
      .replace(/\0.*$/, '')
      .trim()
    fields.push({ name, type: String.fromCharCode(b[at + 11]), length: b[at + 16] })
  }
  if (fields.length === 0) return cut
  // Each record must hold its fields: one deleted-mark byte, then every field.
  if (recordLength < 1 + fields.reduce((n, f) => n + f.length, 0)) return cut

  const rows: ({ text: string; ref: string } | null)[][] = []
  let deleted = 0
  for (let r = 0; r < count; r++) {
    const start = headerLength + r * recordLength
    if (b[start] === 0x2a) {
      deleted++
      continue
    }
    let at = start + 1
    rows.push(
      fields.map(f => {
        const raw = decoder.decode(b.subarray(at, at + f.length)).trim()
        at += f.length
        const text = f.type === 'L' ? (/^[TtYy]$/.test(raw) ? 'Yes' : /^[FfNn]$/.test(raw) ? 'No' : '') : raw
        return text ? { text, ref: `record ${r + 1}, field ${f.name}` } : null
      }),
    )
  }
  const notes =
    deleted > 0
      ? [
          `${deleted} record${deleted === 1 ? '' : 's'} marked deleted in the file ${deleted === 1 ? 'was' : 'were'} left out.`,
        ]
      : []
  return table(
    'DBF',
    fields.map(f => f.name.replace(/_/g, ' ')),
    rows,
    notes,
  )
}

export function readLegacy(bytes: Uint8Array, kind: 'fixed' | 'edi' | 'dbf'): TableReading {
  if (kind === 'fixed') return readFixedWidth(bytes)
  if (kind === 'edi') return readEdi(bytes)
  return readDbf(bytes)
}
