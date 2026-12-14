// Layer 1. Finds a document type's fields in its text by the labels printed
// beside them. No AI. Pure.
//
// It reads; it does not work anything out. A field whose label is not on the page
// is returned empty for the person to fill in, and a value that could be read
// two ways is returned flagged, with the words it came from.

import { parseDocumentDate } from '@/lib/normalise/date'
import { parseNumericValue } from '@/lib/parse-numeric'
import { isStorableUnit } from '@/lib/layer2/canonical-measurement'
import { DOCUMENT_FIELD_DEFINITIONS } from './field-definitions'
import { FIELD_LABELS, LETTERHEAD_FIELD, UNIT_FIELD_OF, type FieldLabels } from './label-vocabulary'
import { readLineItems } from './line-item-reader'
import { lineText, type Cell, type Line } from './page-lines'
import type { ExtractedFieldResult } from './types'

// Not probabilities: the three ways a value is found, against the 0.85 a field
// has to reach to be shown without a question (PRD section 13).
export const LABELLED = 0.95
export const BESIDE = 0.9
export const UNSURE = 0.6

const MAX_VALUE_LENGTH = 120

interface Candidate {
  value: string
  unit: string | null
  source: string
  rank: number
  confidence: number
  doubt: string | null
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = (label: string) => escape(label).replace(/ /g, '[\\s.]+')

const ALL_LABELS = [...new Set(Object.values(FIELD_LABELS).flatMap(f => f.labels))].sort(
  (a, b) => b.length - a.length,
)
const ONLY_A_LABEL = new RegExp(`^(?:${ALL_LABELS.map(pattern).join('|')})(?:\\s*\\([^)]*\\))?[.:#]*$`, 'i')
const NEXT_LABEL = new RegExp(
  `\\s(?:${ALL_LABELS.map(pattern).join('|')}|[\\p{L}./]+)(?:\\s*\\([^)]*\\))?:\\s`,
  'iu',
)
// What a reference looks like when nothing but its place says it is one: letters
// and digits together, or a long number. "Unit 4" and "Block 2" are not.
const CODE = '(?:[A-Z]{1,6}[ /-]?\\d{3,}|(?=[\\w./-]*[A-Z])(?=[\\w./-]*\\d)[A-Z0-9][\\w./-]{4,}|\\d{5,})'
const PLAIN_REFERENCE = new RegExp(
  `[\\s,]+(?:${[
    ...new Set(Object.values(FIELD_LABELS).flatMap(f => (f.kind === 'reference' ? f.labels : []))),
  ]
    .sort((a, b) => b.length - a.length)
    .map(pattern)
    .join('|')})[.]?\\s+(?=${CODE})`,
  'i',
)
const STARTS_WITH_CODE = new RegExp(`^${CODE}`)

const MONTH =
  '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)'
const DATE = new RegExp(
  `\\b(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.](?:\\d{4}|\\d{2})|\\d{1,2}(?:st|nd|rd|th)?[-\\s]+${MONTH}\\.?,?[-\\s]+(?:\\d{4}|\\d{2})|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4})(?![\\d/])`,
  'gi',
)
const NUMBER = /[-−]?\(?(?:[£$€]\s?)?[-−]?(?:\d{1,3}(?:[   '’]\d{3})+(?:[.,]\d+)?|\d[\d.,]*\d|\d)\)?/
const UNIT = /^\s?((?:[a-zA-Z%°£$€][\w³²₂%/.]*)(?:\s?\/\s?[\w³²]+)?)/

const datesIn = (text: string) => [...text.matchAll(DATE)].filter(m => parseDocumentDate(m[0]))

/** What follows a label, cut where the next label on the same line begins. */
function upToNextLabel(rest: string): string {
  const m = NEXT_LABEL.exec(` ${rest}`)
  const labelled = m && m.index > 0 ? rest.slice(0, m.index - 1) : rest
  const plain = PLAIN_REFERENCE.exec(labelled)
  return (plain && plain.index > 0 ? labelled.slice(0, plain.index) : labelled).trim()
}

interface Read {
  value: string
  unit: string | null
  doubt?: string
}

function readNumber(rest: string, def: FieldLabels, labelled: string): Read | null {
  const m = NUMBER.exec(rest)
  // A few words may stand between ("Total consumption this period 48,250 kWh"),
  // but not another figure's whole sentence.
  if (!m || m.index > 30) return null
  const value = m[0].replace('−', '-').trim()
  if (parseNumericValue(value) === null) return null
  if (/^[/:]\d/.test(rest.slice(m.index + m[0].length))) return null
  const token = UNIT.exec(rest.slice(m.index + m[0].length))?.[1]?.replace(/[.,;]+$/, '') ?? null
  const named = /\(([^)]+)\)/.exec(labelled)?.[1]?.trim() ?? null
  const unit = [token, named].find(u => u && (def.units?.test(u) || isStorableUnit(u))) ?? null
  if (def.units && !(unit && def.units.test(unit))) {
    // A figure in some other unit is some other figure.
    if (unit) return null
    if (token && /^(?:p|£|\$|€|days?|%)/i.test(token)) return null
    if (/^[-(]*[£$€]/.test(value)) return null
    return { value, unit: null, doubt: 'No unit is printed beside this figure.' }
  }
  return { value, unit }
}

function readValue(rest: string, def: FieldLabels, labelled: string): Read | null {
  const cut = upToNextLabel(rest)
  if (!cut) return null
  if (def.kind === 'number') return readNumber(cut, def, labelled)
  if (def.kind === 'date') {
    const m = datesIn(cut)[0]
    return m && m.index <= 25 ? { value: m[0], unit: null } : null
  }
  if (def.kind === 'year') {
    const m = /\b(19|20)\d{2}\b/.exec(cut)
    return m ? { value: m[0], unit: null } : null
  }
  if (def.kind === 'reference') {
    const m = /^[#:]?\s*([\p{L}\d][\p{L}\d./_-]*(?:[ ][\p{L}./_-]*\d[\p{L}\d./_-]*)*)/u.exec(
      cut.replace(/^(?:number|no|ref|reference|id|code)\b[.:#]?\s*/i, ''),
    )
    const value = m?.[1].replace(/[.,;]+$/, '')
    if (!value || !/\d/.test(value) || value.length > 40) return null
    // "Invoice 14/02/2026" is a date beside a label, not a reference.
    return parseDocumentDate(value) ? null : { value, unit: null }
  }
  if (def.choices) {
    for (const [re, value] of def.choices) if (re.test(cut)) return { value: value || cut, unit: null }
    return null
  }
  if (!/\p{L}{2}/u.test(cut) || cut.length > MAX_VALUE_LENGTH || ONLY_A_LABEL.test(cut)) return null
  return { value: cut.replace(/[,;]$/, ''), unit: null }
}

/** A value that starts where its label ends, with no colon to say so: "MPRN 9912345607". */
function readPlain(rest: string, def: FieldLabels, label: string): Read | null {
  if (def.kind === 'reference') return STARTS_WITH_CODE.test(rest) ? readValue(rest, def, label) : null
  if (def.kind === 'date') return datesIn(rest)[0]?.index === 0 ? readValue(rest, def, label) : null
  if (def.kind === 'year') return /^(?:19|20)\d{2}\b/.test(rest) ? readValue(rest, def, label) : null
  if (def.kind === 'number') {
    const read = /^[-(]?\d/.test(rest) ? readValue(rest, def, label) : null
    return read?.unit ? read : null
  }
  return null
}

/** The cell after a bare figure, when it is a unit: not the next column's money. */
const unitBeside = (def: FieldLabels, figure: Cell, after: Cell | undefined) =>
  after &&
  def.kind === 'number' &&
  !/\p{L}/u.test(figure.text) &&
  /^[\p{L}%°][\p{L}\d³²/%]{0,9}$/u.test(after.text)
    ? ` ${after.text}`
    : ''

const overlaps = (a: Cell, b: Cell) =>
  Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0 || Math.abs(a.x - b.x) < 12

function candidatesFor(def: FieldLabels, lines: readonly Line[]): Candidate[] {
  const found: Candidate[] = []
  def.labels.forEach((label, rank) => {
    const starts = new RegExp(
      `^(?:the\\s+|your\\s+)?(${pattern(label)}(?:\\s*\\([^)]*\\))?)(?![\\p{L}\\d])[.]?\\s*([:#=–-]*)\\s*(.*)$`,
      'iu',
    )
    const plainly = new RegExp(`[\\s,;(](${pattern(label)})[.]?\\s+(.*)$`, 'iu')
    const inside = new RegExp(`[\\s,;(]((?:${pattern(label)})(?:\\s*\\([^)]*\\))?)\\s*:\\s*(.*)$`, 'iu')
    lines.forEach((line, l) =>
      line.forEach((cell, c) => {
        const add = (read: Read | null, source: string, confidence: number, doubt: string | null = null) => {
          if (!read) return
          const doubts = [read.doubt, doubt].filter(Boolean).join(' ')
          found.push({
            value: read.value,
            unit: read.unit,
            source,
            rank,
            confidence: doubts ? UNSURE : confidence,
            doubt: doubts || null,
          })
        }
        const m = starts.exec(cell.text)
        if (!m) {
          const within = inside.exec(cell.text)
          if (within) return add(readValue(within[2], def, within[1]), cell.text, LABELLED)
          const plain = plainly.exec(cell.text)
          if (plain && (def.kind === 'reference' || /^\p{Lu}/u.test(plain[1])))
            add(readPlain(plain[2], def, plain[1]), cell.text, BESIDE)
          return
        }
        const [, labelled, separator, rest] = m
        if (rest) {
          const explicit = separator.includes(':') || separator.includes('=')
          // Without a colon, "Total" or "From" may just be how a sentence starts.
          const plain = def.kind === 'text' && !def.choices
          const loose = !explicit && !separator && !label.includes(' ') && def.kind !== 'number'
          if (loose) add(readPlain(rest, def, labelled), cell.text, BESIDE)
          else if (explicit || separator || !plain || /^\p{Lu}/u.test(rest))
            add(readValue(rest, def, labelled), cell.text, explicit ? LABELLED : BESIDE)
          return
        }
        const next = line[c + 1]
        if (next && !ONLY_A_LABEL.test(next.text)) {
          const unitAfter = unitBeside(def, next, line[c + 2])
          const read = readValue(next.text + unitAfter, def, labelled)
          if (read) return add(read, `${cell.text} | ${next.text}${unitAfter}`, LABELLED)
        }
        // The value is under its label: a heading, or the top of a column.
        const under = lines.slice(l + 1, l + 4).map(row => row.find(other => overlaps(cell, other)))
        const first = under[0]
        if (!first || ONLY_A_LABEL.test(first.text)) return
        const row = lines[l + 1]
        const unitAfter = unitBeside(def, first, row[row.indexOf(first) + 1])
        const more =
          def.kind === 'number' && under[1] && parseNumericValue(under[1].text) !== null
            ? 'There is more than one figure in this column.'
            : null
        add(readValue(first.text + unitAfter, def, labelled), `${cell.text} | ${lineText(row)}`, BESIDE, more)
      }),
    )
  })
  return found
}

const same = (a: Candidate, b: Candidate) => {
  const [x, y] = [a, b].map(c => c.value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))
  return x === y
}

function best(found: Candidate[]): Candidate | null {
  if (found.length === 0) return null
  const sure = found.filter(c => !c.doubt)
  const pool = sure.length ? sure : found
  const rank = Math.min(...pool.map(c => c.rank))
  const top = pool.filter(c => c.rank === rank)
  const choice = top[0]
  if (top.some(c => !same(c, choice)))
    return { ...choice, confidence: UNSURE, doubt: 'The document gives more than one value for this.' }
  return choice
}

// PERIODS

const RANGE_WORD = '(?:to|until|till|through|and|bis|-|–|—)'
const PERIOD_LINE =
  /period|billing|supply|from|between|charges|cover|dates|usage|consumption|statement|quarter|month/i
const SHORT_RANGE = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(${MONTH}))?\\.?\\s*${RANGE_WORD}\\s*$`,
  'i',
)

function periodIn(text: string): { start: string; end: string } | null {
  const dates = datesIn(text)
  for (let i = 0; i + 1 < dates.length; i++) {
    const between = text.slice(dates[i].index + dates[i][0].length, dates[i + 1].index)
    if (
      new RegExp(`^[\\s,|]*(?:${RANGE_WORD})?[\\s|]*(?:to:?)?[\\s|]*$`, 'i').test(between) &&
      between.trim() !== ''
    )
      return { start: dates[i][0], end: dates[i + 1][0] }
  }
  // "1 March to 31 March 2026" and "1-31 March 2026": the year is said once.
  for (const d of dates) {
    const before = SHORT_RANGE.exec(text.slice(0, d.index))
    const end = new RegExp(`^\\d{1,2}(?:st|nd|rd|th)?\\s+(${MONTH})\\.?,?\\s+(\\d{4}|\\d{2})`, 'i').exec(d[0])
    if (before && end) return { start: `${before[1]} ${before[2] ?? end[1]} ${end[2]}`, end: d[0] }
  }
  return null
}

const MONTH_ONLY = new RegExp(`(?<!\\d\\s?)(?<!\\d(?:st|nd|rd|th)\\s?)\\b(${MONTH})\\.?\\s+(\\d{4})\\b`, 'i')

function readPeriod(lines: readonly Line[]): { start: Candidate; end: Candidate } | null {
  const make = (value: string, source: string, confidence: number, doubt: string | null): Candidate => ({
    value,
    unit: null,
    source,
    rank: 0,
    confidence,
    doubt,
  })
  const texts = lines.map(lineText)
  const ranges = texts.flatMap(t => {
    const p = periodIn(t)
    return p ? [{ ...p, source: t, labelled: PERIOD_LINE.test(t.slice(0, t.indexOf(p.start))) }] : []
  })
  const chosen = ranges.find(r => r.labelled) ?? ranges[0]
  if (chosen) {
    const rivals = ranges.filter(r => r.labelled === chosen.labelled)
    const doubt = rivals.some(r => r.start !== chosen.start || r.end !== chosen.end)
      ? 'The document gives more than one period.'
      : chosen.labelled
        ? null
        : 'No label says what these dates cover.'
    const confidence = doubt ? UNSURE : LABELLED
    return {
      start: make(chosen.start, chosen.source, confidence, doubt),
      end: make(chosen.end, chosen.source, confidence, doubt),
    }
  }
  for (const t of texts) {
    const m = /(?:billing|supply|reporting|statement)?\s*(?:period|month)\b/i.test(t)
      ? MONTH_ONLY.exec(t)
      : null
    const first = m && parseDocumentDate(`1 ${m[1]} ${m[2]}`)
    if (m && first) {
      const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
      return {
        start: make(`1 ${m[1]} ${m[2]}`, t, LABELLED, null),
        end: make(`${last} ${m[1]} ${m[2]}`, t, LABELLED, null),
      }
    }
  }
  return null
}

// LETTERHEAD

const COMPANY =
  /\b(?:ltd|limited|plc|llp|inc|corp|co|company|gmbh|ag|sa|s\.a|srl|bv|nv|a\.?ş|a\.?s|group|energy|gas|power|supply|freight|logistics|recycling|metals|steel|works)\b\.?/i
const TITLE =
  /invoice|bill\b|statement|receipt|note\b|certificate|declaration|order\b|record|report|log\b|sheet|page \d|copy|www\.|@|\d{4}/i

function letterhead(lines: readonly Line[]): Candidate | null {
  for (const line of lines.slice(0, 4)) {
    const cell = line.find(c => COMPANY.test(c.text) && !TITLE.test(c.text) && !c.text.includes(':'))
    if (cell && cell.text.length <= 70)
      return {
        value: cell.text,
        unit: null,
        source: cell.text,
        rank: 0,
        confidence: UNSURE,
        doubt: 'Taken from the top of the page.',
      }
  }
  return null
}

// The whole document

const PERIOD_FIELDS: Record<string, 'start' | 'end'> = {
  period_start: 'start',
  period_end: 'end',
  production_period_start: 'start',
  production_period_end: 'end',
  reporting_period_start: 'start',
  reporting_period_end: 'end',
}

// Not a name: an address, a quoted reply, a question, or a fragment that
// starts with punctuation (a picture's line cut mid-name, refocus 4D).
const NOT_A_PARTY = /@|^>|\?$|^[^\p{L}\p{N}]/u

// "Acme Ltd, North Works, Bilston" names a company and then says where it is.
const PARTY = /(?:_name|_entity|holder|_body)$/
const NAME_THEN_PLACE = /^(.*?\b(?:ltd|limited|plc|llp|inc|gmbh|b\.?v|s\.?a|a\.?ş)\.?),\s.+$/i

export function readByLabels(
  documentType: string,
  pages: readonly { lines: Line[] }[],
): ExtractedFieldResult[] {
  const definitions = DOCUMENT_FIELD_DEFINITIONS[documentType] ?? []
  const lines = pages.flatMap(p => p.lines)
  const whole = lines.map(lineText)
  const period = definitions.some(d => PERIOD_FIELDS[d.name]) ? readPeriod(lines) : null
  const unitFields = UNIT_FIELD_OF[documentType] ?? {}

  const found = new Map<string, Candidate | null>()
  for (const { name } of definitions) {
    const def = FIELD_LABELS[name]
    const side = PERIOD_FIELDS[name]
    let candidate = side && period ? period[side] : def ? best(candidatesFor(def, lines)) : null
    if (!candidate && def?.choiceAnywhere) {
      for (const [re, value] of def.choices ?? []) {
        const at = value ? whole.find(t => re.test(t)) : undefined
        if (!at) continue
        candidate = {
          value,
          unit: null,
          source: at,
          rank: 0,
          confidence: UNSURE,
          doubt: 'Nothing on the page labels this.',
        }
        break
      }
    }
    if (!candidate && LETTERHEAD_FIELD[documentType] === name) candidate = letterhead(lines)
    if (!candidate && name === 'line_items') {
      const items = readLineItems(lines)
      if (items)
        candidate = {
          ...items,
          unit: null,
          rank: 0,
          confidence: UNSURE,
          doubt: 'Check each line against the document.',
        }
    }
    // A party's name is never an email address, a quoted reply or a question:
    // emails and text carry all three near the top (refocus 4B.11).
    if (candidate && PARTY.test(name) && NOT_A_PARTY.test(candidate.value.trim())) candidate = null
    const company = candidate && PARTY.test(name) && NAME_THEN_PLACE.exec(candidate.value)
    if (candidate && company) candidate = { ...candidate, value: company[1] }
    found.set(name, candidate)
  }

  for (const [figure, unitField] of Object.entries(unitFields)) {
    const from = found.get(figure)
    if (from?.unit && !found.get(unitField)) found.set(unitField, { ...from, value: from.unit, unit: null })
  }

  return definitions.map(({ name, admissibility }) => {
    const c = found.get(name) ?? null
    if (!c)
      return {
        fieldName: name,
        rawValue: null,
        rawUnit: null,
        sourceText: '',
        confidenceScore: 0,
        flagged: admissibility === 'compulsory',
        flagReason: null,
      }
    return {
      fieldName: name,
      rawValue: c.value,
      rawUnit: c.unit,
      sourceText: c.source.slice(0, 300),
      confidenceScore: c.confidence,
      flagged: c.doubt !== null,
      flagReason: c.doubt,
    }
  })
}

/** A document type with no field list: every labelled value, for the person to choose from. */
export function readAnyLabels(pages: readonly { lines: Line[] }[]): ExtractedFieldResult[] {
  const fields = new Map<string, ExtractedFieldResult>()
  for (const cell of pages.flatMap(p => p.lines).flat()) {
    const m = /^([\p{L}][\p{L}\d ()/.&-]{1,40}):\s*(\S.{0,120})$/u.exec(cell.text)
    if (!m) continue
    const fieldName = m[1]
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '_')
      .replace(/^_|_$/g, '')
    const rawValue = upToNextLabel(m[2])
    if (!fieldName || !rawValue || fields.has(fieldName) || fields.size >= 40) continue
    fields.set(fieldName, {
      fieldName,
      rawValue,
      rawUnit: null,
      sourceText: cell.text,
      confidenceScore: UNSURE,
      flagged: true,
      flagReason: null,
    })
  }
  return [...fields.values()]
}
