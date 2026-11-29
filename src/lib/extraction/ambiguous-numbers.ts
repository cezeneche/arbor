// Layer 1 — flag a figure whose decimal separator the page does not settle.
// Pure. "24.500" is twenty-four and a half in the UK and twenty-four thousand
// five hundred in Germany, and reading it the wrong way is a thousandfold error.

import { couldBeRead } from '@/lib/parse-numeric'
import { NUMERIC_FIELDS } from '@/lib/review/review-policy'
import type { ExtractedFieldResult } from './types'

const shown = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 6 })

export function flagAmbiguousNumbers(
  fields: readonly ExtractedFieldResult[],
  language: string | null | undefined,
): ExtractedFieldResult[] {
  const foreign = Boolean(language) && language !== 'en' && language !== 'unknown'
  return fields.map(f => {
    if (!NUMERIC_FIELDS.has(f.fieldName)) return f
    const readings = couldBeRead(f.rawValue, { foreign })
    if (!readings) return f
    const reason = `This could be ${shown(readings[1])} or ${shown(readings[0])}. Check it against the document.`
    return { ...f, flagged: true, flagReason: f.flagReason ? `${reason} ${f.flagReason}` : reason }
  })
}
