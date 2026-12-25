// The real-document set (refocus 1.5): the decisions the toolkit makes, kept
// pure so they are tested without any document. The documents, the answer
// sheets and the results live outside the repository (eval/real_set/README.md).
//
// Node runs this file directly (its types are stripped), so it imports nothing:
// the command scripts beside it (setup.mjs, answers.mjs) load it as it is.

/** Every kind of document arbor has, as the schema names them; held to it by a test. */
export const DOCUMENT_KINDS = [
  'ELECTRICITY_BILL',
  'GAS_BILL',
  'FUEL_RECEIPT',
  'RENEWABLE_CERTIFICATE',
  'PRODUCTION_LOG',
  'MATERIAL_INTAKE',
  'BILL_OF_MATERIALS',
  'PROCESS_DATA_SHEET',
  'FREIGHT_INVOICE',
  'DELIVERY_NOTE',
  'CUSTOMS_DECLARATION',
  'BILL_OF_LADING',
  'SUPPLIER_INVOICE',
  'PURCHASE_ORDER',
  'SUPPLIER_QUESTIONNAIRE',
  'EMISSIONS_FACTOR_DOC',
  'ENVIRONMENTAL_CERTIFICATE',
  'CARBON_FOOTPRINT_REPORT',
  'WATER_RECORD',
  'WASTE_RECORD',
  'CROP_YIELD_RECORD',
  'FERTILISER_RECORD',
  'LIVESTOCK_RECORD',
  'LAND_USE_CERTIFICATE',
  'CBAM_DECLARATION',
  'ESG_REPORT',
  'AUDIT_REPORT',
  'PRODUCT_CERTIFICATE',
  'CHAIN_OF_CUSTODY',
  'OTHER',
] as const

/** The units the scorer (eval/arbor_messy/score.py) can compare, with the spellings people type. */
const UNITS: Record<string, string> = {
  kg: 'kg',
  kgs: 'kg',
  kilos: 'kg',
  kilograms: 'kg',
  t: 'tonnes',
  tonne: 'tonnes',
  tonnes: 'tonnes',
  ton: 'tonnes',
  tons: 'tonnes',
  lb: 'lbs',
  lbs: 'lbs',
  kwh: 'kwh',
  mwh: 'mwh',
  l: 'litres',
  ltr: 'litres',
  litre: 'litres',
  litres: 'litres',
  liter: 'litres',
  liters: 'litres',
  m3: 'm3',
  'm³': 'm3',
  pc: 'pcs',
  pcs: 'pcs',
  pieces: 'pcs',
  bundle: 'bundles',
  bundles: 'bundles',
}
const UNIT_NAMES = 'kg, tonnes, lbs, kwh, mwh, litres, m3, pcs, bundles'

export const COLUMNS = [
  'id',
  'file',
  'held_back',
  'document_kind',
  'good_or_bad',
  'why_bad',
  'supplier',
  'reference',
  'date',
  'period_start',
  'period_end',
  'product',
  'quantity',
  'unit',
  'notes',
] as const
type Column = (typeof COLUMNS)[number]
type Row = Partial<Record<Column, string>> & { row: number }

export interface FileSeen {
  name: string
  sha256: string
  bytes: number
  /** The kind arbor's upload check gives it, or why it refuses it. */
  kind?: string
  refused?: string
}

export interface RegisteredDocument {
  id: string
  name: string
  sha256?: string
  bytes?: number
  kind: string
  heldBack: boolean
}

export interface Line {
  product?: string
  qty: number
  unit: string
}

export interface Case {
  id: string
  file: string
  type: string
  kind: 'good' | 'bad'
  format: string
  heldBack: boolean
  why?: string
  supplier?: string[]
  ref?: string
  date?: string
  period?: [string, string]
  lines?: Line[]
}

/**
 * Half the documents are held back, and nobody tunes arbor on them. When the
 * halves are level, a new document's own content decides which it joins, so
 * nobody chooses it.
 */
export function isHeldBack(sha256: string): boolean {
  return parseInt(sha256[0], 16) % 2 === 0
}

/**
 * The half a new document joins: the smaller one, so the halves stay within one
 * of each other; when they are level, the file's own content decides. Once
 * given, a document's half never changes.
 */
function nextHalf(documents: RegisteredDocument[], sha256: string): boolean {
  const held = documents.filter(d => d.heldBack).length
  const open = documents.length - held
  return held === open ? isHeldBack(sha256) : held < open
}

/** Documents in the folder, numbered in the order they first arrived; earlier numbers never change. */
export function register(
  existing: RegisteredDocument[],
  files: FileSeen[],
): {
  documents: RegisteredDocument[]
  added: string[]
  repeats: { name: string; sameAs: string }[]
  refused: { name: string; reason: string }[]
} {
  const documents = [...existing]
  const bySha = new Map(existing.filter(d => d.sha256).map(d => [d.sha256!, d]))
  const added: string[] = []
  const repeats: { name: string; sameAs: string }[] = []
  const refused: { name: string; reason: string }[] = []
  let next = existing.reduce((n, d) => Math.max(n, Number(d.id)), 0)
  for (const f of files) {
    if (f.refused) {
      refused.push({ name: f.name, reason: f.refused })
      continue
    }
    const known = bySha.get(f.sha256)
    if (known) {
      if (known.name !== f.name) repeats.push({ name: f.name, sameAs: known.id })
      continue
    }
    next += 1
    const doc: RegisteredDocument = {
      id: String(next).padStart(2, '0'),
      name: f.name,
      sha256: f.sha256,
      bytes: f.bytes,
      kind: f.kind ?? 'unknown',
      heldBack: nextHalf(documents, f.sha256),
    }
    documents.push(doc)
    bySha.set(f.sha256, doc)
    added.push(doc.id)
  }
  return { documents, added, repeats, refused }
}

/** How a file kind is reported in the per-format scores (refocus 5.2). */
export function formatOf(kind: string): string {
  if (kind === 'pdf') return 'PDF'
  if (['jpeg', 'png', 'heic', 'tiff'].includes(kind)) return 'photo'
  if (['xlsx', 'xls', 'ods', 'csv'].includes(kind)) return 'spreadsheet'
  if (['eml', 'txt', 'docx'].includes(kind)) return 'email or text'
  if (['xml', 'json', 'edi', 'dbf'].includes(kind)) return 'export'
  return kind
}

/** One CSV row per array; quotes only where needed. */
export function toCsv(rows: string[][]): string {
  const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  return rows.map(r => r.map(cell).join(',')).join('\n') + '\n'
}

/** CSV as Excel, Numbers and Google Sheets save it: quotes, commas and line breaks in cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter(r => r.some(v => v.trim() !== ''))
}

/** The answer sheet: the rows already typed are kept; each new document gets one empty row. */
export function answersTemplate(docs: RegisteredDocument[], existing?: string): string {
  const rows = existing ? parseCsv(existing).slice(1) : []
  const have = new Set(rows.map(r => r[0]))
  for (const d of docs) {
    if (have.has(d.id)) continue
    rows.push([d.id, d.name, d.heldBack ? 'yes' : 'no', ...COLUMNS.slice(3).map(() => '')])
  }
  return toCsv([[...COLUMNS], ...rows])
}

function rowsOf(csv: string): Row[] {
  const [head, ...body] = parseCsv(csv)
  const index = head.map(h => h.trim().toLowerCase())
  return body.map((cells, i) => {
    const row: Row = { row: i + 2 }
    COLUMNS.forEach(c => {
      const at = index.indexOf(c)
      const v = at >= 0 ? (cells[at] ?? '').trim() : ''
      if (v) row[c] = v
    })
    return row
  })
}

/** A date as YYYY-MM-DD, from that form or the UK day/month/year; null when it is not a real date. */
export function isoDate(v: string): string | null {
  let y: number, m: number, d: number
  const iso = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const uk = v.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2}|\d{4})$/)
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (uk) [d, m, y] = [Number(uk[1]), Number(uk[2]), Number(uk[3].length === 2 ? `20${uk[3]}` : uk[3])]
  else return null
  const t = new Date(Date.UTC(y, m - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
  return t.toISOString().slice(0, 10)
}

/** A quantity as people write it in the UK: "1,234.5" is 1234.5. */
function quantity(v: string): number | null {
  const n = Number(v.replace(/,/g, '').trim())
  return v.trim() !== '' && Number.isFinite(n) ? n : null
}

const unitOf = (v: string) => UNITS[v.trim().toLowerCase().replace(/\s+/g, '')] ?? null

/** The answer sheet as the scorer's cases, with every problem named in plain words. */
export function casesFromAnswers(
  csv: string,
  docs: RegisteredDocument[],
): { cases: Case[]; problems: string[] } {
  const rows = rowsOf(csv)
  const known = new Map(docs.map(d => [d.id, d]))
  const problems: string[] = []
  const byDoc = new Map<string, Row[]>()
  for (const r of rows) {
    const at = `row ${r.row} (document ${r.id})`
    if (!r.id || !known.has(r.id)) {
      problems.push(`row ${r.row}: document ${r.id ?? '(no number)'} is not in the register`)
      continue
    }
    if (r.document_kind && !(DOCUMENT_KINDS as readonly string[]).includes(r.document_kind))
      problems.push(`${at}: "${r.document_kind}" is not a kind of document arbor knows`)
    if (r.good_or_bad && !['good', 'bad'].includes(r.good_or_bad.toLowerCase()))
      problems.push(`${at}: good_or_bad must be "good" or "bad", not "${r.good_or_bad}"`)
    for (const c of ['date', 'period_start', 'period_end'] as const)
      if (r[c] && !isoDate(r[c]!)) problems.push(`${at}: "${r[c]}" is not a date`)
    if (r.quantity && quantity(r.quantity) === null) problems.push(`${at}: "${r.quantity}" is not a number`)
    if (r.unit && !unitOf(r.unit))
      problems.push(`${at}: "${r.unit}" is not a unit the scorer knows (use one of ${UNIT_NAMES})`)
    if (r.quantity && !r.unit) problems.push(`${at}: the quantity has no unit`)
    byDoc.set(r.id, [...(byDoc.get(r.id) ?? []), r])
  }
  const cases: Case[] = []
  for (const d of docs) {
    const rs = byDoc.get(d.id) ?? []
    const first = (c: Column) => rs.map(r => r[c]).find(Boolean)
    if (!first('document_kind') && !first('good_or_bad')) {
      problems.push(`document ${d.id} has no answers yet`)
      continue
    }
    const base = {
      id: d.id,
      file: `${d.id}_${d.name}`,
      type: first('document_kind') ?? 'OTHER',
      format: formatOf(d.kind),
      heldBack: d.heldBack,
    }
    if ((first('good_or_bad') ?? 'good').toLowerCase() === 'bad') {
      cases.push({ ...base, kind: 'bad', why: first('why_bad') ?? 'not given' })
      continue
    }
    const c: Case = { ...base, kind: 'good' }
    const supplier = first('supplier')
    if (supplier) c.supplier = [supplier]
    const ref = first('reference')
    if (ref) c.ref = ref
    const date = first('date')
    if (date && isoDate(date)) c.date = isoDate(date)!
    const ps = first('period_start')
    const pe = first('period_end')
    if (ps && pe && isoDate(ps) && isoDate(pe)) c.period = [isoDate(ps)!, isoDate(pe)!]
    const lines = rs
      .filter(r => r.quantity && quantity(r.quantity) !== null && r.unit && unitOf(r.unit))
      .map(r => ({
        ...(r.product ? { product: r.product } : {}),
        qty: quantity(r.quantity!)!,
        unit: unitOf(r.unit!)!,
      }))
    if (lines.length) c.lines = lines
    cases.push(c)
  }
  return { cases, problems }
}

/** The scorer's answer file: eval/arbor_messy/expected/cases.json's shape. */
export function expectedFile(entity: string, cases: Case[]) {
  return {
    entity,
    note: 'The real-document set (refocus 1.5), built by eval/real_set/answers.mjs from the agreed answer sheet.',
    cases,
  }
}

const DOC_FIELDS = [
  'document_kind',
  'good_or_bad',
  'supplier',
  'reference',
  'date',
  'period_start',
  'period_end',
] as const

/** What one labeller wrote for each document, in a form two sheets can be compared in. */
function labelled(csv: string) {
  const out = new Map<string, { fields: Partial<Record<Column, string>>; lines: string[] }>()
  for (const r of rowsOf(csv)) {
    if (!r.id) continue
    const doc = out.get(r.id) ?? { fields: {}, lines: [] }
    for (const c of DOC_FIELDS) if (r[c] && !doc.fields[c]) doc.fields[c] = r[c]
    if (r.quantity)
      doc.lines.push(
        `${r.product ?? ''} ${quantity(r.quantity) ?? r.quantity} ${unitOf(r.unit ?? '') ?? r.unit ?? ''}`.trim(),
      )
    out.set(r.id, doc)
  }
  return out
}

const same = (field: string, a?: string, b?: string) => {
  if (!a || !b) return a === b
  if (['date', 'period_start', 'period_end'].includes(field)) return (isoDate(a) ?? a) === (isoDate(b) ?? b)
  return a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * Two labellers' sheets, field by field (refocus 1.5: done when they agree on
 * at least 98% of fields, with every difference settled). A field counts when
 * either labeller filled it; each goods line is one field.
 */
export function compareAnswers(first: string, second: string, docs: RegisteredDocument[]) {
  const a = labelled(first)
  const b = labelled(second)
  const differences: { id: string; field: string; first: string; second: string }[] = []
  let fields = 0
  let agreed = 0
  for (const d of docs) {
    const x = a.get(d.id) ?? { fields: {}, lines: [] }
    const y = b.get(d.id) ?? { fields: {}, lines: [] }
    for (const f of DOC_FIELDS) {
      const p = x.fields[f]
      const q = y.fields[f]
      if (!p && !q) continue
      fields++
      if (same(f, p, q)) agreed++
      else
        differences.push({
          id: d.id,
          field: f === 'document_kind' ? 'kind' : f,
          first: p ?? '',
          second: q ?? '',
        })
    }
    const left = [...x.lines]
    const right = [...y.lines]
    for (const l of [...left]) {
      const at = right.findIndex(r => same('line', r, l))
      if (at >= 0) {
        fields++
        agreed++
        right.splice(at, 1)
        left.splice(left.indexOf(l), 1)
      }
    }
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      fields++
      differences.push({ id: d.id, field: 'line', first: left[i] ?? '', second: right[i] ?? '' })
    }
  }
  return { fields, agreed, share: fields ? agreed / fields : 1, differences }
}

interface RunCase {
  id: string
  status: string
  ms: number
  fields: { flagged: boolean; value: unknown }[]
  confirm?: { outcome?: string } | null
}
interface Summary {
  goodCases: number
  expected: number
  stored: number
  returned: number
  readRight: number
  oneSaveRight: number
}

/**
 * The starting point on real documents (refocus 1.6), from one run and its
 * scores (score.py's summary):
 * - values that reach a usable record: stored of expected;
 * - corrections per document: expected values not read right, each one a value
 *   the person types in or fixes, per good document;
 * - arbor's reading time (a person's checking time is timed in the 4H.9 sessions);
 * - documents refused, at upload or at Save;
 * - values marked unreadable: fields arbor asks a person to type in, with nothing read.
 */
export function baseline(run: RunCase[], s: Summary) {
  const ms = run
    .filter(r => r.status !== 'REJECTED_AT_UPLOAD')
    .map(r => r.ms)
    .sort((a, b) => a - b)
  return {
    documents: run.length,
    reachRecord: { stored: s.stored, expected: s.expected },
    correctionsPerDocument: s.goodCases ? (s.expected - s.readRight) / s.goodCases : 0,
    readingSeconds: {
      median: ms.length ? ms[Math.floor(ms.length / 2)] / 1000 : 0,
      slowest: ms.length ? ms[ms.length - 1] / 1000 : 0,
    },
    refused: [
      ...run.filter(r => r.status === 'REJECTED_AT_UPLOAD').map(r => r.id),
      ...run
        .filter(r => r.status !== 'REJECTED_AT_UPLOAD' && r.confirm?.outcome === 'refused')
        .map(r => r.id),
    ],
    unreadable: run.reduce(
      (n, r) => n + r.fields.filter(f => f.flagged && (f.value === null || f.value === '')).length,
      0,
    ),
    rightAfterOneSave: { right: s.oneSaveRight, of: s.goodCases },
  }
}
