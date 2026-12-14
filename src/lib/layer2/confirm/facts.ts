// Which confirmed values become typed facts, and how (refocus 4C.5, 4C.6). Pure.
//
// The save used to write figures only, so a document with no figure had
// nothing to save and every other value (a bill's meter and invoice number, a
// certificate's number and expiry, a delivery note's reference) was dropped.
// Now every confirmed value that is not a figure is kept as a typed fact, with
// the text it was read from and a trust tier, by the same rules as figures.
//
// Nothing is converted or guessed: a date that cannot be read exactly is kept
// as written, a year is not turned into a date, and a list of lines is kept as
// written until 4E.1 reads each line into its own event.
import type { ExtractionMethod, TrustTier } from '@prisma/client'
import { parseDocumentDate } from '@/lib/normalise/date'
import { isRecordProducingField } from '@/lib/review/confirm-split'
import { MAX_FACT_TEXT, type FactValue, type GroupFact } from '../typed-writer'

type StoredType = 'TEXT' | 'DATE' | 'IDENTIFIER' | 'CODE'

export type HowStored =
  | { as: 'figure' }
  /** Each line its own event, with its description and quantity (4E.1). */
  | { as: 'lines' }
  | { as: 'fact'; valueType: StoredType }
  | { as: 'not stored'; reason: string }

const FIELD_NAME = /^[a-z][a-z0-9_]{0,99}$/

/** Codes from a fixed list, kept exactly: a CN code, a currency, a waste code. */
const CODES = new Set(['commodity_code', 'currency', 'waste_classification'])

/** References that name one document, account, meter, site or item. */
const IDENTIFIER = /(_number|_numbers|_reference|_id|_licence|^vat_number|_url_or_doi)$|^meter_reference$/

/** Whole dates. A year on its own (vintage_year, data_year) is not one. */
const DATE = /(_date|^period_start|^period_end|_period_start|_period_end)$/

export function howStored(fieldName: string): HowStored {
  if (isRecordProducingField(fieldName)) return { as: 'figure' }
  if (fieldName === 'line_items') return { as: 'lines' }
  if (!FIELD_NAME.test(fieldName)) {
    return {
      as: 'not stored',
      reason:
        'A goods-line field named by its position; each line becomes its own event when line items are read (4E.1).',
    }
  }
  if (CODES.has(fieldName)) return { as: 'fact', valueType: 'CODE' }
  if (DATE.test(fieldName)) return { as: 'fact', valueType: 'DATE' }
  if (IDENTIFIER.test(fieldName)) return { as: 'fact', valueType: 'IDENTIFIER' }
  return { as: 'fact', valueType: 'TEXT' }
}

export interface ExtractedValue {
  rawValue: string | null
  sourceText: string | null
  confidenceScore: number
}

function valueOf(type: StoredType, text: string): FactValue {
  if (type === 'DATE') {
    const date = parseDocumentDate(text)
    // Kept as written when it cannot be read exactly: never a guessed date.
    return date ? { type: 'DATE', date } : { type: 'TEXT', text }
  }
  return { type, text }
}

/**
 * The facts a confirmation writes. A value read from the document keeps its
 * source text and is Verified when the document is (a corrected reading too:
 * the person checked it against the text). A value the person typed in where
 * the document gave nothing is Declared, like a typed-in figure.
 */
export function factsFromConfirmed(input: {
  confirmed: ReadonlyMap<string, string>
  extracted: ReadonlyMap<string, ExtractedValue>
  documentTier: TrustTier
}): { facts: GroupFact[]; notStored: { name: string; reason: string }[] } {
  const facts: GroupFact[] = []
  const notStored: { name: string; reason: string }[] = []

  for (const [name, raw] of input.confirmed) {
    const text = raw.trim()
    // Cleared by the person: the document does not state it.
    if (!text) continue
    const how = howStored(name)
    if (how.as === 'figure' || how.as === 'lines') continue
    if (how.as === 'not stored') {
      notStored.push({ name, reason: how.reason })
      continue
    }

    if (text.length > MAX_FACT_TEXT) {
      notStored.push({ name, reason: `Longer than ${MAX_FACT_TEXT.toLocaleString('en-GB')} characters.` })
      continue
    }

    const read = input.extracted.get(name)
    const sourceText = read?.sourceText?.trim() ? read.sourceText : null
    const wasRead = Boolean((read?.rawValue ?? '').trim()) && sourceText !== null
    const corrected = wasRead && (read!.rawValue ?? '').trim() !== text
    const extractionMethod: ExtractionMethod = wasRead ? 'DOCUMENT_AI' : 'MANUAL_ENTRY'
    const trustTier: TrustTier = wasRead && input.documentTier === 'A' ? 'A' : 'B'

    facts.push({
      name,
      value: valueOf(how.valueType, text),
      sourceText: wasRead ? sourceText : null,
      // A value the person checked or typed is as sure as they are.
      confidenceScore: wasRead && !corrected ? read!.confidenceScore : 1,
      trustTier,
      extractionMethod,
    })
  }
  return { facts, notStored }
}
