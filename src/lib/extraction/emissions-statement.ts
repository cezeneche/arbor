// Layer 1. A supplier's emissions statement, read as a document (refocus 4E.2).
// Pure. Reading, not calculating: every figure is the one the supplier
// printed, in the unit printed beside it. Nothing is multiplied, added or
// derived (a per-tonne figure is never turned into a total, or the reverse).
//
// The goods line (CN code, quantity, origin) is read by the goods-line reader;
// this reads what the statement says about the whole of it.
import { LABELLED } from './label-reader'
import { lineText, type Line } from './page-lines'
import type { ExtractedFieldResult } from './types'

/** Documents that are supplier emissions statements. */
const STATEMENTS = new Set(['CBAM_DECLARATION'])

const NUMBER = '(\\d[\\d.,]*)'
const TCO2E = '(t\\s?CO2e)'
const PER_TONNE = '(t\\s?CO2e\\s*/\\s*t)'
/** A value runs to the next "Label:" on the line, or to its end. */
const UNTIL_NEXT_LABEL = '(.+?)(?=\\s+\\p{Lu}\\p{Ll}+(?:\\s\\p{Ll}+)?:\\s|\\s\\|\\s|$)'

const TEXT_FIELDS: [string, RegExp][] = [
  ['operator_name', new RegExp(`\\b(?:Operator|Producer|Manufacturer):\\s*${UNTIL_NEXT_LABEL}`, 'u')],
  ['installation_name', new RegExp(`\\bInstallation:\\s*${UNTIL_NEXT_LABEL}`, 'u')],
  ['supporting_data_reference', new RegExp(`\\bReference:\\s*${UNTIL_NEXT_LABEL}`, 'u')],
  ['calculation_methodology', /\bMethod(?:ology)?:\s*(.+)$/u],
]

const FIGURES: [string, RegExp][] = [
  [
    'embedded_emissions_tco2e',
    new RegExp(`\\bTotal\\s+direct\\s+(?:embedded\\s+)?emissions:\\s*${NUMBER}\\s*${TCO2E}(?!\\s*/)`, 'i'),
  ],
  [
    'embedded_emissions_per_tonne',
    new RegExp(`\\bSpecific\\s+direct\\s+(?:embedded\\s+)?emissions:\\s*${NUMBER}\\s*${PER_TONNE}`, 'i'),
  ],
  [
    'indirect_emissions_per_tonne',
    new RegExp(`\\bSpecific\\s+indirect\\s+(?:embedded\\s+)?emissions:\\s*${NUMBER}\\s*${PER_TONNE}`, 'i'),
  ],
]

const KEPT_AS_TEXT = new Set(['indirect_emissions_per_tonne'])

const PERIOD = /\b(?:Production|Reporting)\s+period:\s*(.+?)\s+(?:to|until|–|-)\s+(.+?)(?=\s\|\s|$)/i

const field = (
  fieldName: string,
  rawValue: string,
  rawUnit: string | null,
  sourceText: string,
): ExtractedFieldResult => ({
  fieldName,
  rawValue: rawValue.trim(),
  rawUnit,
  sourceText,
  confidenceScore: LABELLED,
  flagged: false,
  flagReason: null,
})

export function readEmissionsStatement(
  documentType: string,
  pages: readonly { lines: Line[] }[],
): ExtractedFieldResult[] {
  if (!STATEMENTS.has(documentType)) return []
  const found = new Map<string, ExtractedFieldResult>()
  const take = (f: ExtractedFieldResult) => {
    if (!found.has(f.fieldName) && f.rawValue) found.set(f.fieldName, f)
  }
  for (const line of pages.flatMap(p => p.lines)) {
    const text = lineText(line)
    for (const [name, re] of TEXT_FIELDS) {
      const m = re.exec(text)
      if (m) take(field(name, m[1], null, text))
    }
    for (const [name, re] of FIGURES) {
      const m = re.exec(text)
      if (!m) continue
      const unit = m[2].replace(/\s/g, '')
      // A figure Arbor keeps as text (not one of its stored figures) keeps its
      // unit in the text, so nothing printed is lost.
      if (KEPT_AS_TEXT.has(name)) take(field(name, `${m[1]} ${unit}`, null, text))
      else take(field(name, m[1], unit, text))
    }
    const period = PERIOD.exec(text)
    if (period) {
      take(field('production_period_start', period[1], null, text))
      take(field('production_period_end', period[2], null, text))
    }
  }
  return [...found.values()]
}
