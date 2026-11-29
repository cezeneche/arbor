// Query interpreter without AI: reads a question by the words it knows. Pure, and
// in front of Layer 3 exactly as the model parser is. It fills the same filters,
// so nothing after it differs, including what the caller is allowed to see.
//
// A filter it cannot read is never silently dropped: a word it did not use is
// listed, a name it does not know is reported as unknown, and a question it
// mostly does not follow is not answered.

import { parseDocumentDate } from '@/lib/normalise/date'
import { normaliseIdentityName } from '@/lib/entity-resolution/blocking'
import { resolveFieldName, type VocabularyEntry } from './field-vocabulary'
import type { DataDomain, ParsedQuery, ParserSupplier, QueryType, TrustTier } from './nl-parser'

export interface KeywordQuery extends ParsedQuery {
  /** The documents a figure came from, when the question names one kind. */
  documentTypes?: string[]
  /** Words in the question that were not used. */
  ignored: string[]
}

export interface KeywordContext {
  vocabulary: readonly VocabularyEntry[]
  suppliers: readonly ParserSupplier[]
  ownName?: string | null
  today: Date
}

const SUBJECTS: readonly (readonly [RegExp, DataDomain, (string | string[])?])[] = [
  [/\belectric(?:ity|al)?\b/gi, 'ENERGY', 'ELECTRICITY_BILL'],
  [/\b(?:natural )?gas\b(?! oil)/gi, 'ENERGY', 'GAS_BILL'],
  [/\b(?:diesel|petrol|fuels?|hvo|lpg|gas oil)\b/gi, 'ENERGY', 'FUEL_RECEIPT'],
  [
    /\b(?:regos?|recs|renewable(?: energy)?(?: certificates?)?|green energy)\b/gi,
    'ENERGY',
    'RENEWABLE_CERTIFICATE',
  ],
  [/\bwaste\s*(?:&|and)\s*water\b/gi, 'WASTE_AND_WATER'],
  [/\b(?:waste|disposal|recycling)\b/gi, 'WASTE_AND_WATER', 'WASTE_RECORD'],
  [/\bwater\b/gi, 'WASTE_AND_WATER', 'WATER_RECORD'],
  [/\b(?:bills? of lading|lading)\b/gi, 'LOGISTICS', 'BILL_OF_LADING'],
  [/\bdelivery notes?\b/gi, 'LOGISTICS', 'DELIVERY_NOTE'],
  [
    /\b(?:freight|shipping|transport|haulage|logistics|shipments?|carriers?|deliver(?:y|ies))\b/gi,
    'LOGISTICS',
  ],
  [
    /\bcustoms(?: declarations?)?\b|\bimport (?:entry|entries|declarations?)\b|\bimports\b/gi,
    'COMPLIANCE',
    'CUSTOMS_DECLARATION',
  ],
  [/\bcbam(?: declarations?)?\b/gi, 'COMPLIANCE', ['CBAM_DECLARATION', 'CUSTOMS_DECLARATION']],
  [/\b(?:compliance|regulatory|certificates?|certifications?)\b/gi, 'COMPLIANCE'],
  [/\b(?:supplier )?invoices?\b/gi, 'MATERIALS', 'SUPPLIER_INVOICE'],
  [/\bpurchase orders?\b/gi, 'MATERIALS', 'PURCHASE_ORDER'],
  [/\b(?:material intake|intake|goods received)\b/gi, 'MATERIALS', 'MATERIAL_INTAKE'],
  [/\b(?:raw )?materials?\b|\bsteel\b|\baluminium\b|\binputs?\b/gi, 'MATERIALS'],
  [/\b(?:production|produced|output|manufactur(?:ed|ing)|batch(?:es)?)\b/gi, 'PRODUCTION'],
  [/\b(?:emissions?|carbon|co2e?|ghg|greenhouse(?: gas(?:es)?)?)\b/gi, 'EMISSIONS'],
  [/\b(?:fertilisers?|fertilizers?)\b/gi, 'AGRICULTURE', 'FERTILISER_RECORD'],
  [/\b(?:livestock|herd|cattle|sheep|pigs|poultry)\b/gi, 'AGRICULTURE', 'LIVESTOCK_RECORD'],
  [/\b(?:crops?|harvests?)\b/gi, 'AGRICULTURE', 'CROP_YIELD_RECORD'],
  [/\b(?:agricultur(?:e|al)|farm(?:ing)?)\b/gi, 'AGRICULTURE'],
  [/\b(?:energy|power|kwh|mwh)\b/gi, 'ENERGY'],
]

const CALCULATION =
  /\b(?:totals?|sum|averages?|mean|combined|add(?:ed)? up|percent(?:age)?s?|ratios?|intensity|footprint|per (?:tonne|unit|kg|site|employee)|how many|compared?(?: (?:to|with))?)\b|%/gi
const GAP =
  /\b(?:missing|gaps?|not (?:been )?(?:submitted|sent|shared|provided|uploaded|recorded)|(?:don'?t|do not) (?:we )?have|lacking|incomplete)\b/gi
const HISTORY =
  /\b(?:over time|trends?|histor(?:y|ical)|chang(?:e|ed|ing)|quarter by quarter|month by month|year (?:on|by) year|increas\w+|decreas\w+)\b/gi
const SUPPLY = /\b(?:our |my |all |the )?(?:suppliers?|supply chain|vendors?)(?:'s?|s')?(?!\w)/gi
const NEGATION = /\b(?:except|excluding|exclude|without|other than|apart from|but not)\b/i
const NOT_VERIFIED = /\b(?:not|never|un|non)[- ]?(?:yet )?verified\b/gi

const TIERS: readonly (readonly [RegExp, TrustTier])[] = [
  [/\bverified\b/gi, 'A'],
  [/\bdeclared\b|\b(?:still )?needs? a document\b/gi, 'B'],
  [/\bestimated\b/gi, 'C'],
]

const FILLER = new Set(
  (
    'a an and any all are as at be been between by can could data did do does document documents figure figures find for from ' +
    'get give had has have how i in is it its latest list look me much my of on or our ours please record recorded records ' +
    'reading readings report s see show tell than that the their them there these they this those to up us use used using usage consume consumed ' +
    'consumption was we were what when where which who will with would you your about during within bill bills bought buy ' +
    'purchased entries entry stored hold held available status period dates date company business site year years month ' +
    "months quarter quarters still need needs only also may recent i'd like want know value values amount amounts quantity each every"
  ).split(' '),
)

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]
const MONTH =
  '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)'
const ORDINALS = ['first', 'second', 'third', 'fourth']

interface Span {
  start: string
  end: string
}
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)
const monthOf = (name: string) => MONTHS.findIndex(m => m.startsWith(name.toLowerCase().slice(0, 3)))
const months = (y: number, from: number, to = from): Span => ({
  start: iso(y, from, 1),
  end: iso(y, to + 1, 0),
})
const quarter = (y: number, q: number): Span => months(y, q * 3, q * 3 + 2)
const shiftDay = (day: string, by: number) =>
  new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10)

/** One period in words, and where it stands in the text. */
function readSpan(text: string, today: Date): (Span & { from: number; to: number }) | null {
  const y = today.getUTCFullYear()
  const m = today.getUTCMonth()
  const q = Math.floor(m / 3)
  // The latest one that has begun, when the question gives no year.
  const recent = (month: number) => (month <= m ? y : y - 1)
  const rules: [RegExp, (g: RegExpExecArray) => Span | null][] = [
    [
      /\b(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}[/.]\d{2,4})\b/i,
      g => {
        const d = parseDocumentDate(g[1])?.toISOString().slice(0, 10)
        return d ? { start: d, end: d } : null
      },
    ],
    [
      /\bq([1-4])[ ,]*(?:of )?(20\d{2})?\b/i,
      g => quarter(g[2] ? Number(g[2]) : recent((Number(g[1]) - 1) * 3), Number(g[1]) - 1),
    ],
    [
      /\b(?:the )?(first|second|third|fourth) quarter(?: of)?(?: (20\d{2}))?\b/i,
      g => {
        const n = ORDINALS.indexOf(g[1].toLowerCase())
        return quarter(g[2] ? Number(g[2]) : recent(n * 3), n)
      },
    ],
    [new RegExp(`\\b${MONTH}\\.?(?: of)?[ ,]+(20\\d{2})\\b`, 'i'), g => months(Number(g[2]), monthOf(g[1]))],
    [
      /\b(?:the )?(?:last|past) (\d{1,2}) months\b/i,
      g => ({ start: iso(y, m - Number(g[1]), today.getUTCDate()), end: iso(y, m, today.getUTCDate()) }),
    ],
    [
      /\b(?:the )?(last|previous|this|current) (year|quarter|month)\b/i,
      g => {
        const back = /last|previous/i.test(g[1]) ? 1 : 0
        if (/year/i.test(g[2])) return months(y - back, 0, 11)
        if (/month/i.test(g[2])) return months(y, m - back)
        return quarter(y, q - back)
      },
    ],
    [new RegExp(`\\b${MONTH}\\b`, 'i'), g => months(recent(monthOf(g[1])), monthOf(g[1]))],
    [/\b(20\d{2})\b/, g => months(Number(g[1]), 0, 11)],
  ]
  let best: (Span & { from: number; to: number }) | null = null
  for (const [re, make] of rules) {
    const g = re.exec(text)
    // "may I see" is not a month; "in May" and "May 2026" are.
    if (!g || (g[0] === 'may' && !/\b(?:in|for|during|since|until|to|from) $/.test(text.slice(0, g.index))))
      continue
    const span = make(g)
    if (span && (!best || g.index < best.from)) best = { ...span, from: g.index, to: g.index + g[0].length }
  }
  return best
}

function readPeriod(text: string, today: Date): { start?: string; end?: string; rest: string } {
  const first = readSpan(text, today)
  if (!first) return { rest: text }
  const after = text.slice(first.to)
  const joined = /^\s*(?:to|until|and|-|–|through)\s*/i.exec(after)
  const second = joined ? readSpan(after.slice(joined[0].length), today) : null
  if (joined && second && second.from === 0) {
    // "January to March 2026": the year is said once, and belongs to both.
    const bare = new RegExp(`^${MONTH}$`, 'i').exec(text.slice(first.from, first.to).trim())
    const start = bare ? months(Number(second.start.slice(0, 4)), monthOf(bare[1])).start : first.start
    if (start <= second.end) {
      const tail = after.slice(joined[0].length + second.to)
      return { start, end: second.end, rest: `${text.slice(0, first.from)} ${tail}` }
    }
  }
  const before = text.slice(0, first.from)
  const side = /\b(since|from|after|before|until|up to|by)\s*(?:the )?$/i.exec(before)
  const word = side?.[1].toLowerCase()
  const rest = `${side ? before.slice(0, side.index) : before} ${after}`
  if (word === 'since') return { start: first.start, rest }
  if (word === 'after') return { start: shiftDay(first.end, 1), rest }
  if (word === 'before') return { end: shiftDay(first.start, -1), rest }
  if (word === 'until' || word === 'up to') return { end: first.end, rest }
  return { start: first.start, end: first.end, rest }
}

const distinctive = (name: string) =>
  normaliseIdentityName(name)
    .split(' ')
    .filter(w => w.length >= 4)

/** A supplier named in the question: one the caller may see, or a name it does not know. */
function readSupplier(
  text: string,
  suppliers: readonly ParserSupplier[],
): { id?: string; name?: string; rest: string } {
  const plain = ` ${normaliseIdentityName(text)} `
  const whole = suppliers.filter(s => plain.includes(` ${normaliseIdentityName(s.name)} `))
  const found =
    whole.length > 0
      ? whole
      : suppliers.filter(s =>
          distinctive(s.name)
            .slice(0, 1)
            .some(w => plain.includes(` ${w} `) || plain.includes(` ${w}s `)),
        )
  if (found.length > 0) {
    const words = new Set(found.flatMap(s => normaliseIdentityName(s.name).split(' ')))
    const named: string[] = []
    const rest = text
      .split(/\s+/)
      .filter(token => {
        const key = normaliseIdentityName(token.replace(/['’]s?$/, '').replace(/[?.,!]+$/, ''))
        const hit = key !== '' && words.has(key)
        if (hit) named.push(token.replace(/['’]s?[?.,!]*$|[?.,!]+$/g, ''))
        return !hit && !/^(?:ltd|limited|plc|gmbh|inc)\.?$/i.test(token)
      })
      .join(' ')
    return found.length === 1
      ? { id: found[0].id, name: found[0].name, rest }
      : { name: named.join(' '), rest }
  }
  return { rest: text }
}

/** Capitalised words left over once everything known has been taken out. */
function readUnknownName(rest: string): { name: string; rest: string } | null {
  const tokens = [...rest.matchAll(/[\p{L}\p{N}&.'’-]+/gu)].map(t => ({ text: t[0], at: t.index }))
  const isName = (t?: { text: string }) =>
    Boolean(t) && /^\p{Lu}/u.test(t!.text) && !FILLER.has(t!.text.toLowerCase().replace(/['’]s?$/, ''))
  for (let i = 0; i < tokens.length; i++) {
    if (!isName(tokens[i])) continue
    let j = i
    while (
      isName(tokens[j + 1]) &&
      /^\s+$/.test(rest.slice(tokens[j].at + tokens[j].text.length, tokens[j + 1].at))
    )
      j++
    const possessive = /['’]s?$/.test(tokens[j].text)
    // The first word of a question is capitalised whatever it is.
    if (i === 0 && j === 0 && !possessive) continue
    const end = tokens[j].at + tokens[j].text.length
    return {
      name: rest.slice(tokens[i].at, end).replace(/['’]s?$/, ''),
      rest: `${rest.slice(0, tokens[i].at)} ${rest.slice(end)}`,
    }
  }
  return null
}

export function parseByKeywords(question: string, ctx: KeywordContext): KeywordQuery | null {
  if (NEGATION.test(question)) return null
  let rest = ` ${question.replace(/[’]/g, "'")} `
  let understood = 0
  const take = (re: RegExp) => {
    const hit = rest.search(new RegExp(re.source, re.flags.replace('g', ''))) >= 0
    if (hit) {
      rest = rest.replace(re, ' ')
      understood++
    }
    return hit
  }

  if (ctx.ownName) {
    const own = new Set(normaliseIdentityName(ctx.ownName).split(' '))
    const before = rest
    rest = rest
      .split(/\s+/)
      .filter(t => !/^\p{Lu}/u.test(t) || !own.has(normaliseIdentityName(t.replace(/'s?$/, ''))))
      .join(' ')
    if (rest.trim() !== before.trim()) understood++
  }
  const supplier = readSupplier(rest, ctx.suppliers)
  rest = ` ${supplier.rest} `
  if (supplier.name) understood++

  const period = readPeriod(rest, ctx.today)
  rest = ` ${period.rest} `
  if (period.start || period.end) understood++

  const ignored: string[] = []
  if (take(NOT_VERIFIED)) ignored.push('not verified')
  const isCalculation = take(CALCULATION)
  const gap = take(GAP)
  const history = take(HISTORY)

  const domains = new Set<DataDomain>()
  const types: (string[] | null)[] = []
  for (const [re, domain, documentTypes] of SUBJECTS) {
    if (!take(re)) continue
    domains.add(domain)
    types.push(documentTypes ? [documentTypes].flat() : null)
  }
  const supply = take(SUPPLY)
  let trustTier: TrustTier | undefined
  for (const [re, tier] of TIERS) if (take(re)) trustTier ??= tier

  const unknown = supplier.name ? null : readUnknownName(rest)
  if (unknown) rest = unknown.rest

  const words = [...rest.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu)].map(m =>
    m[0].toLowerCase().replace(/'s?$/, ''),
  )
  // What is left may be the plain name of a field the store holds.
  const fieldName = resolveFieldName(words.filter(w => !FILLER.has(w)).join('_') || null, [...ctx.vocabulary])
  if (!fieldName) ignored.push(...words.filter(w => w && !FILLER.has(w)))
  else understood++

  // "What records do we have?" is a question; "hello" is not.
  const aboutRecords = /\b(?:records?|data|figures?|documents?)\b/i.test(question)
  if (understood === 0 && !unknown && !aboutRecords) return null
  if (ignored.length >= 3 || ignored.length > Math.max(1, understood + (aboutRecords ? 1 : 0))) return null

  const named = Boolean(supplier.name || unknown)
  const queryType: QueryType = gap
    ? 'gap'
    : named || supply
      ? 'supply_chain'
      : history
        ? 'historical'
        : 'entity'
  const domain = domains.size === 1 ? [...domains][0] : undefined
  // One subject that is a whole area widens the rest to it.
  const documentTypes =
    types.length > 0 && types.every(t => t !== null) ? [...new Set(types.flat() as string[])] : undefined
  // Two areas, one of them whole, is not something the filters can say.
  if (domains.size > 1 && !documentTypes) return null

  return {
    interpretation: 'your question',
    isCalculation,
    queryType,
    ...(domain ? { domain } : {}),
    ...(documentTypes ? { documentTypes } : {}),
    ...(fieldName ? { fieldName } : {}),
    ...(period.start ? { periodStart: period.start } : {}),
    ...(period.end ? { periodEnd: period.end } : {}),
    ...(trustTier ? { trustTier } : {}),
    ...(supplier.id ? { supplierEntityId: supplier.id } : {}),
    ...(supplier.name || unknown ? { supplierName: supplier.name ?? unknown!.name } : {}),
    ignored,
  }
}
