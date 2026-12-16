// A value's state in review, in plain words (refocus 4H.7). Pure.
// Confidence scores and flag codes stay behind it: a supplier sees what to do.
const DATE_FIELD = /(^|_)(date|period_start|period_end|expiry|issued|from|to)$|_date_|^period_/

export function fieldStatus(f: {
  fieldName: string
  /** What was read, or null. */
  rawValue: string | null
  /** What the field holds now. */
  value: string
  flagged: boolean
  /** "Needed", "Optional"…: shown when nothing else is to be said. */
  required: string
}): string {
  const read = (f.rawValue ?? '').trim()
  const now = f.value.trim()
  if (!read && !now) return 'Could not be read'
  if (now !== read) return 'You typed this in'
  if (f.flagged) return DATE_FIELD.test(f.fieldName) ? 'Check this date' : 'Check this'
  return f.required
}
