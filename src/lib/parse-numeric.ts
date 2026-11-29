// Shared numeric parsing for extracted and user-entered values. Pure.
//
// Values reach the write path as strings in whatever form the document printed:
// "48,250", "24.500,00", "12 480", "£1,200.50". parseFloat stopped at the first
// character it did not expect, which silently corrupted stored quantities by up
// to 1000×. A string that is not exactly one number is null, so a person is
// asked instead.
//
// The rules match Nucleos's parse_quantity: the rightmost separator that could
// be a decimal point is the decimal point. A lone separator before exactly three
// digits can be either; it is read as the UK writes it, a dot for decimals and a
// comma for thousands, unless the document is known to do otherwise.

const CURRENCY = /^(?:[£$€]|gbp|usd|eur)\s*/i
const SPACE = /[\s  ']/g
const NUMBER =
  /^([+-]?)(\d[\d.,]*)(e[+-]?\d+)?(?:\s*(?:[a-z%°£$€][\p{L}\p{N}%/°²³₂.^-]*(?:\s[\p{L}][\p{L}\p{N}/₂]*)?))?$/iu

interface Parts {
  whole: string
  sep: string
  fraction: string
}

/** The number's one separator and what stands either side, when it has one. */
function loneSeparator(digits: string): Parts | null {
  const m = /^(\d+)([.,])(\d+)$/.exec(digits)
  return m ? { whole: m[1], sep: m[2], fraction: m[3] } : null
}

/** Whether nothing in the number itself says what its separator means. */
const undecided = (p: Parts, spaced: boolean) =>
  p.fraction.length === 3 && p.whole.length <= 3 && !p.whole.startsWith('0') && !spaced

function read(
  raw: string | null | undefined,
): { sign: number; digits: string; exponent: string; spaced: boolean } | null {
  if (raw == null) return null
  let text = String(raw).trim()
  let sign = 1
  const bracketed = /^\((.*)\)$/.exec(text)
  if (bracketed) {
    sign = -1
    text = bracketed[1].trim()
  }
  text = text.replace(CURRENCY, '')
  // Spaces group thousands only between a digit and exactly three more.
  const joined = text.replace(/(\d)[\s  '](?=\d{3}(?!\d))/g, '$1')
  const spaced = joined !== text
  const m = NUMBER.exec(joined.trim())
  if (!m) return null
  if (m[1] === '-') sign = -sign
  return { sign, digits: m[2].replace(SPACE, '').replace(/[.,]$/, ''), exponent: m[3] ?? '', spaced }
}

export interface NumericOptions {
  /** The separator this document writes decimals with. UK documents use a dot. */
  decimal?: '.' | ','
}

export function parseNumericValue(raw: string | null | undefined, opts: NumericOptions = {}): number | null {
  const r = read(raw)
  if (!r) return null
  const decimal = opts.decimal ?? '.'

  let plain: string
  const lone = loneSeparator(r.digits)
  if (lone) {
    const isDecimal = undecided(lone, r.spaced) ? lone.sep === decimal : true
    plain = isDecimal ? `${lone.whole}.${lone.fraction}` : lone.whole + lone.fraction
  } else if (/^\d+$/.test(r.digits)) {
    plain = r.digits
  } else {
    // Several separators: all but the last group thousands, and must look it.
    const last = Math.max(r.digits.lastIndexOf('.'), r.digits.lastIndexOf(','))
    const sep = r.digits[last]
    const onlyOneKind = !r.digits.includes(sep === '.' ? ',' : '.')
    const whole = onlyOneKind ? r.digits : r.digits.slice(0, last)
    const fraction = onlyOneKind ? '' : r.digits.slice(last + 1)
    if (!/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(whole) || fraction.includes(sep)) return null
    plain = whole.replace(/[.,]/g, '') + (fraction ? `.${fraction}` : '')
  }
  const n = Number(plain + r.exponent)
  return Number.isFinite(n) ? r.sign * n : null
}

/**
 * Both readings of a number the page does not settle, smaller first; null when
 * only one is possible. A lone comma is thousands in an English document and is
 * only in doubt in a foreign one.
 */
export function couldBeRead(
  raw: string | null | undefined,
  opts: { foreign?: boolean } = {},
): [number, number] | null {
  const r = read(raw)
  const lone = r && loneSeparator(r.digits)
  if (!r || !lone || !undecided(lone, r.spaced)) return null
  if (lone.sep === ',' && !opts.foreign) return null
  return [r.sign * Number(`${lone.whole}.${lone.fraction}`), r.sign * Number(lone.whole + lone.fraction)]
}
