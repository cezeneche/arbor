import { normaliseExtractionResponse } from '../response-schema'
import { buildFusedFields, collectFieldSamples } from '../fusion'
import { evaluateAdmissibility } from '../admissibility'
import { DOCUMENT_FIELD_DEFINITIONS } from '../field-definitions'
import { flagAmbiguousNumbers } from '../ambiguous-numbers'
import type { ExtractedFieldResult } from '../types'

const ENTITY = 'Midland Precision Engineering Ltd'
const bill = (over: Record<string, string | null> = {}): ExtractedFieldResult[] =>
  DOCUMENT_FIELD_DEFINITIONS.ELECTRICITY_BILL.map(d => ({
    fieldName: d.name,
    rawValue:
      d.name in over
        ? over[d.name]
        : d.name === 'read_type'
          ? 'Actual'
          : d.name === 'account_holder_name'
            ? ENTITY
            : d.name === 'total_consumption_kwh'
              ? '48,250'
              : 'x',
    rawUnit: null,
    sourceText: 'x',
    confidenceScore: 0.95,
    flagged: false,
    flagReason: null,
  }))
const assess = (over: Record<string, string | null>) =>
  evaluateAdmissibility('ELECTRICITY_BILL', bill(over), ENTITY)

// The prompt asks for line items as an array and the check accepted only text,
// so every line item on every document was read and then thrown away.
describe('what the model returns is kept', () => {
  it('keeps an array as JSON', () => {
    const items = [{ description: 'Tube', quantity: '6.75', unit: 'MT' }]
    const out = normaliseExtractionResponse({
      fields: [{ fieldName: 'line_items', rawValue: items, confidenceScore: 0.9 }],
    })!
    expect(out.discardedFieldCount).toBe(0)
    expect(JSON.parse(out.fields[0].rawValue!)).toEqual(items)
  })
  it('keeps a bare number and a true/false', () => {
    const out = normaliseExtractionResponse({
      fields: [
        { fieldName: 'quantity', rawValue: 14320, confidenceScore: 0.9 },
        { fieldName: 'assured', rawValue: false, confidenceScore: 0.9 },
      ],
    })!
    expect(out.fields.map(f => f.rawValue)).toEqual(['14320', 'false'])
  })
  it('reads an empty array as an empty array, not as nothing', () => {
    const out = normaliseExtractionResponse({
      fields: [{ fieldName: 'line_items', rawValue: [], confidenceScore: 0.9 }],
    })!
    expect(out.fields[0].rawValue).toBe('[]')
  })
})

// The model wrote that -48,250 kWh was "physically implausible" and flagged it.
// Fusion replaced that with "did the samples agree", and they did.
describe('the model’s own doubt survives agreement', () => {
  const sample = (flagged: boolean, why: string | null): ExtractedFieldResult => ({
    fieldName: 'total_consumption_kwh',
    rawValue: '-48,250',
    rawUnit: 'kWh',
    sourceText: 's',
    confidenceScore: 0.6,
    flagged,
    flagReason: why,
  })
  const fuse = (samples: ExtractedFieldResult[]) =>
    buildFusedFields(collectFieldSamples(samples.map(s => ({ fields: [s] }))), [
      {
        field_name: 'total_consumption_kwh',
        consensus: '-48,250',
        agreement: 3,
        k: 3,
        posterior_mean: 0.8,
        ci_low: 0,
        ci_high: 1,
      },
    ])[0]

  it('is flagged when a sample said so', () => {
    const f = fuse([
      sample(true, 'Negative consumption'),
      sample(false, null),
      sample(true, 'Negative consumption'),
    ])
    expect(f.flagged).toBe(true)
    expect(f.flagReason).toBe('Negative consumption')
  })
  it('is not flagged when none did', () => {
    expect(fuse([sample(false, null), sample(false, null), sample(false, null)]).flagged).toBe(false)
  })
})

describe('what can be Verified', () => {
  it.each([
    ['ESTIMATED'],
    ['Estimated'],
    ['E'],
    ['estimated reading'],
    ['E (estimated reading) for present; A (actual) for previous'],
  ])('an estimated read (%s) cannot', read => {
    expect(assess({ read_type: read }).tier).toBe('B')
  })
  it.each([['ACTUAL'], ['Actual'], ['A'], ['Actual (smart meter)'], ['Smart']])(
    'an actual read (%s) can',
    read => {
      expect(assess({ read_type: read }).tier).toBe('A')
    },
  )
  it('a read type nobody recognises cannot', () => {
    expect(assess({ read_type: 'see note 4' }).tier).toBe('B')
  })
  it('another company’s bill cannot', () => {
    expect(assess({ account_holder_name: 'Unrelated Bakery Ltd' }).tier).toBe('B')
  })
  it.each([
    ['Midland Precision Engineering Limited'],
    ['MIDLAND PRECISION ENGINEERING LTD.'],
    ['Midland Precision Eng. Ltd'],
    ['Midland Precision Engineering Ltd, North Works'],
  ])('the same company spelled %s can', name => {
    expect(assess({ account_holder_name: name }).tier).toBe('A')
  })
  it('a negative quantity cannot', () => {
    expect(assess({ total_consumption_kwh: '-48,250' }).tier).toBe('B')
  })
})

describe('flagAmbiguousNumbers', () => {
  const f = (rawValue: string): ExtractedFieldResult => ({
    fieldName: 'quantity',
    rawValue,
    rawUnit: 'kg',
    sourceText: '',
    confidenceScore: 0.95,
    flagged: false,
    flagReason: null,
  })
  it('asks about a number the page does not settle', () => {
    const [out] = flagAmbiguousNumbers([f('24.500')], 'en')
    expect(out.flagged).toBe(true)
    expect(out.flagReason).toMatch(/24,500 or 24\.5/)
  })
  it('asks about a lone comma only on a document that is not in English', () => {
    expect(flagAmbiguousNumbers([f('24,500')], 'en')[0].flagged).toBe(false)
    expect(flagAmbiguousNumbers([f('24,500')], 'de')[0].flagged).toBe(true)
  })
  it('leaves settled numbers and text alone', () => {
    expect(flagAmbiguousNumbers([f('48,250'), f('S355J2')], 'en').some(x => x.flagged)).toBe(false)
  })
})
