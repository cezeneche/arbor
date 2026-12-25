// Layer 1. What kind of document this is, by rules: the words each kind
// prints (refocus 4E.6). Pure; never a model.
//
// Each kind scores the signals it carries. The reading is sure only when one
// kind clearly leads; when it disagrees with the person's choice, the person is
// asked one plain question, never shown a menu. A document that carries no
// kind's signals is said to be no document arbor reads: case 30, a pub menu
// uploaded as an electricity bill.

type Signal = [RegExp, number]

/** Goods weighed in kilos or tonnes: a weak sign of a delivery or goods-in record. */
const GOODS = /\b\d[\d.,]*\s?(?:kg|kgs|kilos?|t|tonnes?|tons?)\b/i

const SIGNALS: Record<string, Signal[]> = {
  ELECTRICITY_BILL: [
    [/\bmpan\b|meter point (?:reference|admin)|supply number/i, 4],
    [/\belectricity\b/i, 2],
    [/\bkwh\b/i, 1],
    [/account holder|supply address|standing charge|unit rate/i, 2],
  ],
  GAS_BILL: [
    [/\bmprn\b/i, 4],
    [/\bgas\b(?!\s*oil)/i, 2],
    [/\bkwh\b|calorific|\bm3\b/i, 1],
  ],
  FUEL_RECEIPT: [
    [/\b(?:diesel|petrol|unleaded|gas ?oil|hvo|derv|lpg)\b/i, 2],
    [/\bpump\b|\blitres?\b|\bltrs?\b|\d\s?l\b/i, 2],
    [/\breceipt\b|\brcpt\b/i, 1],
  ],
  SUPPLIER_INVOICE: [
    [/\binvoice\b|\brechnung\b|\bfacture\b|\bfattura\b|\bfactura\b|\bfaktura\b/i, 3],
    [
      /\bvat\b|\bust\b|\bmwst\b|\beori\b|incoterm|sold to|bill to|unit price|amount due|\bmenge\b|\bpreis\b/i,
      1,
    ],
  ],
  FREIGHT_INVOICE: [
    [/\bfreight\b|\bhaulage\b|\bcarriage\b/i, 4],
    [/\bshipper\b|\bconsignee\b|\bcarrier\b|container|bill of lading/i, 1],
  ],
  DELIVERY_NOTE: [
    [/delivery note|despatch note|dispatch note|goods delivery/i, 4],
    [/\bdelivered\b|received by|\bdespatch\b|\bloaded\b|\bshipped\b|\bdn\s?\d/i, 1],
    [GOODS, 1],
  ],
  MATERIAL_INTAKE: [
    [/material intake|goods[- ]in\b|goods received|intake record/i, 4],
    [/receiving entity|received into/i, 1],
    [GOODS, 1],
  ],
  PURCHASE_ORDER: [[/purchase order|\bp\.?o\.? (?:number|no)\b/i, 4]],
  CUSTOMS_DECLARATION: [
    [/import declaration|customs declaration|export declaration/i, 3],
    [/movement reference|\bmrn\b|\bcds\b|commodity code/i, 3],
  ],
  CBAM_DECLARATION: [
    // Its own title: an invoice that mentions embedded emissions is still an invoice.
    [/declaration of embedded emissions|emissions (?:statement|declaration)/i, 4],
    [/embedded emissions|\bcbam\b|2023\/956/i, 2],
  ],
  RENEWABLE_CERTIFICATE: [
    [/guarantee of origin|\brego\b|renewable energy certificate/i, 4],
    [/\bcertificate\b/i, 1],
    [/\brenewable\b/i, 1],
  ],
  WASTE_RECORD: [
    [/waste transfer note|consignment note/i, 4],
    [/duty of care|\bewc\b/i, 2],
  ],
  PRODUCTION_LOG: [
    [/production log|shop log|press shop|production record/i, 3],
    [/\bbatch\b/i, 1],
    [/\bmade:|\bproduced\b|\boutput\b/i, 1],
  ],
}

/** How strong a reading must be, and how far ahead of the next, to be sure. */
const AT_LEAST = 3
const SURE_AT = 4
const SURE_LEAD = 2

export type TypeReading = { type: string; sure: boolean } | { type: null; sure: false }

/** Lines at the top, where a document's title is: a signal there counts twice. */
const TITLE_LINES = 3

export function recogniseType(text: string): TypeReading {
  const top = text
    .split('\n')
    .filter(l => l.trim())
    .slice(0, TITLE_LINES)
    .join('\n')
  const scores = Object.entries(SIGNALS)
    .map(([type, signals]) => ({
      type,
      score: signals.reduce((n, [re, w]) => n + (re.test(text) ? w : 0) + (re.test(top) ? w : 0), 0),
    }))
    .sort((a, b) => b.score - a.score)
  const [best, next] = scores
  // Nothing of any kind arbor reads: a menu, a letter, the wrong file.
  if (!best || best.score === 0) return { type: null, sure: false }
  const sure = best.score >= Math.max(SURE_AT, AT_LEAST) && best.score - (next?.score ?? 0) >= SURE_LEAD
  return { type: best.type, sure }
}

/** The kinds of document arbor can recognise, as a person names them. */
export const NAMES: Record<string, string> = {
  ELECTRICITY_BILL: 'electricity bill',
  GAS_BILL: 'gas bill',
  FUEL_RECEIPT: 'fuel receipt',
  SUPPLIER_INVOICE: 'supplier invoice',
  FREIGHT_INVOICE: 'freight invoice',
  DELIVERY_NOTE: 'delivery note',
  MATERIAL_INTAKE: 'goods-in record',
  PURCHASE_ORDER: 'purchase order',
  CUSTOMS_DECLARATION: 'customs declaration',
  CBAM_DECLARATION: 'supplier emissions statement',
  RENEWABLE_CERTIFICATE: 'renewable energy certificate',
  WASTE_RECORD: 'waste transfer note',
  PRODUCTION_LOG: 'production log',
}

/** A kind of document as a person names it, with its article: "an electricity bill". */
export function typeName(type: string): string {
  const name = NAMES[type] ?? type.toLowerCase().replace(/_/g, ' ')
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`
}

/**
 * The one question to ask when the reading disagrees with the person's choice,
 * or null. Unsure readings ask nothing: the person's choice stands.
 */
export function typeQuestion(
  chosen: string,
  reading: TypeReading,
): { suggested: string | null; question: string } | null {
  // Uploaded without choosing (refocus 4E.8), and not recognised for sure.
  if (chosen === 'OTHER') {
    return reading.type
      ? {
          suggested: reading.type,
          question: `What kind of document is this? It may be ${typeName(reading.type)}.`,
        }
      : { suggested: null, question: 'What kind of document is this? arbor could not tell.' }
  }
  // A kind the rules cannot recognise is the person's to say: nothing to ask.
  if (!SIGNALS[chosen]) return null
  if (reading.type === null) {
    return {
      suggested: null,
      question: `This does not look like ${typeName(chosen)}, or any document arbor reads. Check it is the right file.`,
    }
  }
  if (!reading.sure || reading.type === chosen) return null
  return {
    suggested: reading.type,
    question: `This looks like ${typeName(reading.type)}, not ${typeName(chosen)}. Which is it?`,
  }
}
