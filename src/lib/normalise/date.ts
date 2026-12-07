// A date as a document prints it. Pure.
//
// Date.parse is not a reader of documents: it takes "01/03/2026" for 3 January
// and gives up on "31/03/2026", "14.02.2026" and "1st March 2026". Day first, as
// the UK and Europe write it; month first only when day first is not a date.

const MONTHS: Record<string, number> = {}
for (const [i, names] of [
  'jan januar janvier',
  'feb februar fevrier',
  'mar marz mars',
  'apr april avril',
  'may mai',
  'jun juni juin',
  'jul juli juillet',
  'aug august aout',
  'sep sept september septembre',
  'oct okt october oktober octobre',
  'nov november novembre',
  'dec dez december dezember decembre',
].entries()) {
  for (const name of names.split(' ')) MONTHS[name] = i + 1
}

function day(year: number, month: number, date: number): Date | null {
  const d = new Date(Date.UTC(year, month - 1, date))
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === date ? d : null
}

const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y))

function monthNumber(name: string): number | undefined {
  const plain = name
    .normalize('NFKD')
    .replace(/[^a-z]/gi, '')
    .toLowerCase()
  return MONTHS[plain] ?? (plain.length > 3 ? MONTHS[plain.slice(0, 3)] : undefined)
}

/** The day a printed date names, at midnight UTC, or null when it names none. */
export function parseDocumentDate(raw: string | null | undefined): Date | null {
  const text = (raw ?? '')
    .trim()
    .replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '')
    .replace(/[\sT,]+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\.\d+)?\s*(?:Z|[+-]\d{2}:?\d{2}|am|pm)?$/i, '')
  if (!text) return null

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text) ?? /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(text)
  if (m) return day(Number(m[1]), Number(m[2]), Number(m[3]))

  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(text)
  if (m) {
    const year = fullYear(m[3])
    return day(year, Number(m[1]), Number(m[2])) ?? day(year, Number(m[2]), Number(m[1]))
  }

  m = /^(\d{1,2})(?:st|nd|rd|th|\.)?[-\s]+(\p{L}{3,10})\.?,?[-\s]+(\d{4}|\d{2})$/u.exec(text)
  if (m) {
    const month = monthNumber(m[2])
    return month ? day(fullYear(m[3]), month, Number(m[1])) : null
  }

  m = /^(\p{L}{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/u.exec(text)
  if (m) {
    const month = monthNumber(m[1])
    return month ? day(Number(m[3]), month, Number(m[2])) : null
  }
  return null
}
