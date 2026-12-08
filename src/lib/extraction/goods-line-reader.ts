// Layer 1. Reads the goods on a customs declaration or a supplier invoice — one
// commodity code, description, origin and net mass per item — and the
// document's own references, with no model and no Nucleos (refocus 2.2). Pure.
//
// It produces the goods-line field names (`lines[0].cn_code`, `import_date`)
// that review, confirm and the tier policy already use for these documents, so
// only the reader changes. It reads what the page says and nothing more: no
// scope, emissions, method or relief, which are CBAM's and stay in Nucleos.
//
// Every value must prove its shape before it is kept, and carries the line it
// was read from. A value that is not there stays missing for a person to see.

import { lineText, type Line } from './page-lines'
import type { ExtractedFieldResult } from './types'
import { parseNumericValue } from '@/lib/parse-numeric'
import { parseDocumentDate } from '@/lib/normalise/date'
import { toExtractedFieldRows } from '@/lib/nucleos/field-mapper'
import { readByLabels } from './label-reader'
import type { CbamExtractionResult, ExtractedFieldDraft, GoodsLineDraft } from '@/lib/nucleos/contract'

export const GOODS_LINE_READER = 'arbor-goods-lines'
export const GOODS_LINE_READER_VERSION = `${GOODS_LINE_READER}:v1`

/** A value read with a label beside it. */
const LABELLED = 0.9
/** A value the page leaves in some doubt, such as a code matched to a row by order. */
const BY_ORDER = 0.7

const KG_PER: Record<string, number> = {
  kg: 1,
  kgs: 1,
  kilo: 1,
  kilos: 1,
  kilogram: 1,
  kilograms: 1,
  t: 1000,
  mt: 1000,
  tonne: 1000,
  tonnes: 1000,
  ton: 1000,
  tons: 1000,
  lb: 0.45359237,
  lbs: 0.45359237,
}

const COUNTRY_NAMES: Record<string, string> = {
  'united kingdom': 'GB',
  'great britain': 'GB',
  uk: 'GB',
  england: 'GB',
  germany: 'DE',
  deutschland: 'DE',
  turkey: 'TR',
  türkiye: 'TR',
  turkiye: 'TR',
  türkei: 'TR',
  china: 'CN',
  india: 'IN',
  france: 'FR',
  italy: 'IT',
  spain: 'ES',
  netherlands: 'NL',
  belgium: 'BE',
  poland: 'PL',
  ukraine: 'UA',
  'south korea': 'KR',
  korea: 'KR',
  japan: 'JP',
  'united states': 'US',
  usa: 'US',
  vietnam: 'VN',
  'viet nam': 'VN',
  egypt: 'EG',
  brazil: 'BR',
  taiwan: 'TW',
  norway: 'NO',
  sweden: 'SE',
}

interface Found {
  value: string
  source: string
  confidence: number
}

const found = (value: string, source: string, confidence = LABELLED): Found => ({
  value,
  source: source.trim().slice(0, 300),
  confidence,
})

function kilograms(raw: string, unit: string, decimal: '.' | ','): number | null {
  const factor = KG_PER[unit.toLowerCase()]
  const n = parseNumericValue(raw, { decimal })
  if (factor === undefined || n === null || n <= 0) return null
  return Math.round(n * factor * 1000) / 1000
}

/** The decimal separator a document writes, when its numbers settle it. */
function decimalOf(text: string): '.' | ',' {
  return /\d{1,3}(?:\.\d{3})+,\d/.test(text) || /\b\d+,\d{1,2}\s*(?:kg|t|eur|€)/i.test(text) ? ',' : '.'
}

/** An eight-digit code as digits; a shorter one kept as printed, for review to flag. */
function codeDigits(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.length >= 8) return digits.slice(0, 8)
  return digits.length >= 4 ? digits : null
}

function country(raw: string): string | null {
  const text = raw.trim()
  const code = /^([A-Z]{2})\b(?![a-z])/.exec(text)
  if (code) return code[1]
  const name = text
    .toLowerCase()
    .replace(/\s*[(|].*$/, '')
    .replace(/[.,;].*$/, '')
    .trim()
  return COUNTRY_NAMES[name] ?? null
}

function isoDate(raw: string): string | null {
  const d = parseDocumentDate(raw)
  return d ? d.toISOString().slice(0, 10) : null
}

const ORIGIN_LABEL =
  /(?:country of origin|country of production|origin country|ursprungsland(?: der ware)?|pays d'?origine|paese di origine|pa[ií]s de origen|\borigin)\s*(?:code)?\s*[:\-]?\s*/i

function originIn(text: string): string | null {
  const m = ORIGIN_LABEL.exec(text)
  return m ? country(text.slice(m.index + m[0].length)) : null
}

const MRN = /\b(\d{2}[A-Z]{2}[0-9A-Z]{14})\b/
const MRN_LABEL = /(?:movement reference number|\bMRN\b|declaration reference|entry reference)\s*[:#]?\s*/i
const EORI = /\bEORI(?:\s*(?:no\.?|number|nummer))?\s*[:#]?\s*([A-Z]{2}\s?\d[\d ]{6,16}\d)/i
const IMPORTER = /^(?:importer|consignee|declarant)\s*(?:\/\s*\w+\s*)?:\s*(.+?)(?:\s+EORI\b.*)?$/i
const BUYER =
  /(?:sold to|bill to|invoice to|buyer|rechnungsempf[äa]nger|customer|declarant|^to)\s*:\s*(?:\|\s*)?(.+?)(?:\s+(?:EORI|Reference)\b.*|,.*)?$/i
const BUYER_LABEL_ALONE = /^(?:sold to|bill to|invoice to|buyer|rechnungsempf[äa]nger|customer|to)\s*:\s*$/i
const INVOICE_NUMBER =
  /(?:rechnungs-?nr\.?|invoice\s*(?:no\.?|number|#)|commercial invoice|invoice|\bno\.?)\s*[:#]?\s*([A-Z]{1,6}[A-Z0-9]*[-/][A-Z0-9][A-Z0-9\-/]{2,24})/i
const DECLARATION_DATE =
  /(?:declaration date|acceptance date|date of acceptance|import date)\s*:?\s*([0-9][0-9./ -]{6,10}[0-9])/i
const INVOICE_DATE =
  /(?:rechnungsdatum|invoice date|\bdate)\s*:?\s*((?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4})|(?:\d{4}-\d{2}-\d{2})|(?:\d{1,2}\s+[A-Za-zä]+\.?\s+\d{4}))/i

/** A buyer whose label ends its cell, with the name in the same column on the next line. */
function buyerBelowLabel(rows: readonly Line[]): Found | null {
  for (let l = 0; l + 1 < rows.length; l++) {
    const at = rows[l].findIndex(c => BUYER_LABEL_ALONE.test(c.text.trim()))
    if (at < 0) continue
    const below = rows[l + 1]
    const cell = below.find(c => Math.abs(c.x - rows[l][at].x) < 40) ?? below[at]
    const name = cell?.text.trim()
    if (name && /[a-z]{2}/i.test(name) && !/\d{2}/.test(name))
      return found(name, `${lineText(rows[l])}\n${lineText(below)}`)
  }
  return null
}

/** The first match across the document's lines, with the line it came from. */
function first(lines: readonly string[], re: RegExp, convert: (m: RegExpExecArray) => string | null) {
  for (const line of lines) {
    const m = re.exec(line)
    const value = m && convert(m)
    if (value) return found(value, line)
  }
  return null
}

interface Item {
  cn: Found | null
  description: Found | null
  mass: Found | null
  origin: Found | null
  /** Read beside the net mass where a form prints it (refocus 4A.4). */
  gross?: Found | null
}

const GROSS_MASS =
  /gross\s+(?:mass|weight)\s*(?:\(([a-z]{1,6})\))?\s*:?\s*([0-9][0-9.,  ]*[0-9]|[0-9])\s*([a-z]{1,9})?\b/i

// Whole words: "CN codes: a / b / c" lists an invoice's codes and is not an item's label.
const COMMODITY_LABEL =
  /(?:commodity code|cn code|tariff code|hs\/cn|hs code|warennummer|box\s*33)\b\s*[:]?\s*/i
const NET_MASS =
  /(?:net mass|net weight|nett mass|nett weight|nettogewicht|nettomasse|masse nette|poids net)\s*(?:\(([a-z]{1,6})\))?\s*:?\s*([0-9][0-9.,  ]*[0-9]|[0-9])\s*([a-z]{1,9})?\b/i
const DESCRIPTION = /^(?:goods description|description of goods|description)\s*:\s*(.+)$/i

/** A declaration's goods items: each starts at a commodity code and runs to the next. */
function declarationItems(lines: readonly string[], decimal: '.' | ','): Item[] {
  const items: Item[] = []
  let current: Item | null = null
  for (const line of lines) {
    const code = COMMODITY_LABEL.exec(line)
    if (code) {
      const digits = codeDigits(line.slice(code.index + code[0].length).split(/\s{2,}|\|/)[0])
      if (digits) {
        current = { cn: found(digits, line), description: null, mass: null, origin: null }
        items.push(current)
      }
    }
    if (!current) continue
    const description = DESCRIPTION.exec(line)
    if (description && !current.description) current.description = found(description[1].trim(), line)
    const origin = originIn(line)
    if (origin && !current.origin) current.origin = found(origin, line)
    const mass = NET_MASS.exec(line)
    if (mass && !current.mass) {
      const kg = kilograms(mass[2], mass[1] ?? mass[3] ?? 'kg', decimal)
      if (kg !== null) current.mass = found(String(kg), line)
    }
    const gross = GROSS_MASS.exec(line)
    if (gross && !current.gross) {
      const kg = kilograms(gross[2], gross[1] ?? gross[3] ?? 'kg', decimal)
      if (kg !== null) current.gross = found(String(kg), line)
    }
  }
  return items
}

const CODE_CELL = /^\d{4}[ .]?\d{2}[ .]?\d{2}(?:[ .]?\d{2})?$/
const MASS_CELL = /^([0-9][0-9.,  ]*)\s*([a-z]{1,9})$/i
const NUMBER_CELL = /^[0-9][0-9.,  ]*$/
const TOTAL_ROW = /^(?:sub\s?-?total|total|gesamt|summe)\b/i
const CODES_LINE = /(?:cn|hs|commodity)\s+codes?\s*:\s*(.+)$/i

/** Goods in a table: a row with a mass (and a unit), optionally a code, and a description. */
function tableItems(rows: readonly Line[], decimal: '.' | ','): Item[] {
  const items: Item[] = []
  for (const row of rows) {
    const cells = row.map(c => c.text.trim())
    if (cells.length < 2 || TOTAL_ROW.test(cells[0])) continue
    const source = lineText(row)
    let mass: number | null = null
    for (let i = 0; i < cells.length && mass === null; i++) {
      const inCell = MASS_CELL.exec(cells[i])
      if (inCell && KG_PER[inCell[2].toLowerCase()] !== undefined)
        mass = kilograms(inCell[1], inCell[2], decimal)
      else if (NUMBER_CELL.test(cells[i]) && KG_PER[cells[i + 1]?.toLowerCase() ?? ''] !== undefined)
        mass = kilograms(cells[i], cells[i + 1], decimal)
    }
    if (mass === null) continue
    const code = cells.find(c => CODE_CELL.test(c))
    const description = cells
      .filter(c => !CODE_CELL.test(c) && /[a-z]{3}/i.test(c) && !MASS_CELL.test(c))
      .sort((a, b) => b.length - a.length)[0]
    items.push({
      cn: code ? found(codeDigits(code) as string, source) : null,
      description: description ? found(description, source) : null,
      mass: found(String(mass), source),
      origin: null,
    })
  }
  return items
}

/** Codes listed on their own line, matched to the rows by order when the counts agree. */
function codesByOrder(lines: readonly string[], items: Item[]): void {
  if (items.length === 0 || items.some(i => i.cn)) return
  for (const line of lines) {
    const m = CODES_LINE.exec(line)
    if (!m) continue
    const codes = m[1]
      .split(/[\/;]|,(?=\s*\d)/)
      .map(c => codeDigits(c.replace(/[^\d .]/g, '').trim()))
      .filter((c): c is string => c !== null)
    if (codes.length !== items.length) return
    codes.forEach((code, i) => (items[i].cn = found(code, line, BY_ORDER)))
    return
  }
}

const PROSE_ITEM =
  /(?:hs\/cn|cn code|commodity code|\bcn|\bhs)\s*:?\s*(\d{4}[ .]?\d{2}[ .]?\d{2})\s+(.+?)\s+(?:net (?:weight|mass))\s*:?\s*([0-9][0-9.,  ]*[0-9]|[0-9])\s*([a-z]{1,9})\b/i

/** A goods line written as a sentence. */
function proseItems(lines: readonly string[], decimal: '.' | ','): Item[] {
  const items: Item[] = []
  for (const line of lines) {
    const m = PROSE_ITEM.exec(line)
    if (!m) continue
    const kg = kilograms(m[3], m[4], decimal)
    if (kg === null) continue
    const origin = originIn(line.slice(m.index + m[0].length))
    items.push({
      cn: found(codeDigits(m[1]) as string, line),
      description: found(m[2].trim(), line),
      mass: found(String(kg), line),
      origin: origin ? found(origin, line) : null,
    })
  }
  return items
}

const LOOSE_CODE = /(?:\bCN|\bHS|commodity code|tariff code)\s*:?\s*(\d{4}[ .]?\d{2}[ .]?\d{2})\b/i
const LOOSE_QUANTITY =
  /(?:quantity|net mass|net weight|weight)[^:\d]{0,30}:?\s*([0-9][0-9.,  ]*[0-9]|[0-9])\s*([a-z]{1,9})\b/i

/**
 * One item on a document with no table: a labelled code and a labelled mass
 * anywhere on the page. Pairing them is an inference, so the mass is marked for
 * a person to check.
 */
function looseItem(lines: readonly string[], decimal: '.' | ','): Item[] {
  const code = first(lines, LOOSE_CODE, m => codeDigits(m[1]))
  const mass = first(lines, LOOSE_QUANTITY, m => {
    const kg = kilograms(m[1], m[2], decimal)
    return kg === null ? null : String(kg)
  })
  if (!code || !mass) return []
  const description = first(lines, /^goods\s*:\s*(.+?)(?:,\s*(?:CN|HS)\b.*)?$/i, m => m[1].trim())
  return [{ cn: code, description, mass: { ...mass, confidence: BY_ORDER }, origin: null }]
}

function field(name: string, f: Found | null): ExtractedFieldDraft | null {
  if (!f) return null
  return {
    field_name: name,
    raw_value: f.value,
    raw_unit: null,
    source_text: f.source,
    confidence: f.confidence,
    extractor: GOODS_LINE_READER,
    flags: [],
  }
}

/** The goods and references on a customs declaration or supplier invoice, as review rows. */
export function readGoodsLines(
  documentType: string,
  pages: readonly { lines: Line[] }[],
): ExtractedFieldResult[] {
  const rows = pages.flatMap(p => p.lines)
  const lines = rows.map(lineText)
  const text = lines.join('\n')
  const decimal = decimalOf(text)
  const customs = documentType === 'CUSTOMS_DECLARATION'

  let items = declarationItems(lines, decimal)
  if (items.length === 0) items = tableItems(rows, decimal)
  if (items.length === 0) items = proseItems(lines, decimal)
  if (items.length === 0) items = looseItem(lines, decimal)
  codesByOrder(lines, items)

  const origin = first(lines, ORIGIN_LABEL, m => country(m.input.slice(m.index + m[0].length)))
  const importer = customs
    ? first(lines, IMPORTER, m => m[1].trim())
    : (first(lines, BUYER, m => m[1].trim() || null) ?? buyerBelowLabel(rows))

  const scalars = [
    field('importer_name', importer),
    field(
      'importer_eori',
      first(lines, EORI, m => m[1].replace(/\s/g, '').toUpperCase()),
    ),
    field(
      'entry_reference',
      customs
        ? first(lines, MRN_LABEL, m => MRN.exec(m.input.slice(m.index + m[0].length))?.[1] ?? null)
        : null,
    ),
    field('import_date', customs ? first(lines, DECLARATION_DATE, m => isoDate(m[1])) : null),
    field('invoice_number', customs ? null : first(lines, INVOICE_NUMBER, m => m[1])),
    field('invoice_date', customs ? null : first(lines, INVOICE_DATE, m => isoDate(m[1]))),
    field('origin_country', origin),
  ].filter((f): f is ExtractedFieldDraft => f !== null)

  const goods: GoodsLineDraft[] = items.map((item, index) => {
    const lineOrigin = item.origin ?? origin
    const evidence = (
      [
        ['cn_code', item.cn],
        ['description', item.description],
        ['net_mass_kg', item.mass],
        ['origin_country', lineOrigin],
      ] as const
    ).flatMap(([name, f]) =>
      f
        ? [
            {
              field: `lines[${index}].${name}`,
              value: f.value,
              source: GOODS_LINE_READER,
              confidence: f.confidence,
              snippet: f.source,
            },
          ]
        : [],
    )
    return {
      line_index: index,
      cn_code: item.cn?.value ?? null,
      description: item.description?.value ?? null,
      net_mass_kg: item.mass ? Number(item.mass.value) : null,
      origin_country: lineOrigin?.value ?? null,
      flags: [],
      evidence,
    }
  })

  const result: CbamExtractionResult = {
    document_id: '',
    document_class: customs ? 'customs_declaration' : 'invoice',
    fields: scalars,
    lines: goods,
    flags: [],
    engine: { engine_version: GOODS_LINE_READER_VERSION } as CbamExtractionResult['engine'],
  }
  // An invoice's supplier, from its letterhead, in the invoice's own field name.
  const supplier = customs
    ? null
    : readByLabels('SUPPLIER_INVOICE', pages).find(f => f.fieldName === 'supplier_name' && f.rawValue)
  const rowsOut = toExtractedFieldRows(result).map(row => ({
    fieldName: row.fieldName,
    rawValue: row.rawValue,
    rawUnit: row.rawUnit,
    sourceText: row.sourceText,
    confidenceScore: row.confidenceScore,
    flagged: row.flagged,
    flagReason: row.flagReason,
  }))
  // Gross mass, and the flag when the net mass is above it: impossible, so one of
  // the two was misread and a person must correct it (refocus 4A.4).
  items.forEach((item, index) => {
    if (!item.gross) return
    rowsOut.push({
      fieldName: `lines[${index}].gross_mass_kg`,
      rawValue: item.gross.value,
      rawUnit: 'kg',
      sourceText: item.gross.source,
      confidenceScore: item.gross.confidence,
      flagged: false,
      flagReason: null,
    })
    const net = rowsOut.find(r => r.fieldName === `lines[${index}].net_mass_kg`)
    if (net && Number(net.rawValue) > Number(item.gross.value)) {
      const reason = `net_above_gross:net ${net.rawValue} kg is more than gross ${item.gross.value} kg; one was misread`
      net.flagged = true
      net.flagReason = net.flagReason ? `${net.flagReason}; ${reason}` : reason
    }
  })
  return supplier ? [...rowsOut, supplier] : rowsOut
}

/**
 * Empty fields for a declaration or invoice Arbor could not read (refocus 4A.5),
 * so the person can type its figures in. Nothing is read, so nothing is filled.
 */
export function goodsLineSkeleton(documentType: string): ExtractedFieldResult[] {
  const customs = documentType === 'CUSTOMS_DECLARATION'
  const names = [
    'importer_name',
    ...(customs ? ['entry_reference', 'import_date'] : ['invoice_number', 'invoice_date']),
    'origin_country',
    'lines[0].cn_code',
    'lines[0].description',
    'lines[0].net_mass_kg',
  ]
  return names.map(fieldName => ({
    fieldName,
    rawValue: null,
    rawUnit: fieldName.endsWith('net_mass_kg') ? 'kg' : null,
    sourceText: '',
    confidenceScore: 0,
    flagged: false,
    flagReason: null,
  }))
}
