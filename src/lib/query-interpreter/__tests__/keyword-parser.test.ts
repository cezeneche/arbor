import { parseByKeywords } from '../keyword-parser'
import { buildQuerySuggestions } from '@/lib/layer3/query-suggestions'
import { DOMAIN_LABELS } from '@/lib/domain-labels'

const TODAY = new Date('2026-11-29T12:00:00Z')
const VOCAB = [
  { domain: 'ENERGY', fieldName: 'total_consumption_kwh', unit: 'kwh' },
  { domain: 'WASTE_AND_WATER', fieldName: 'quantity', unit: 'kg' },
]
const SUPPLIERS = [
  { id: 's1', name: 'Borusan Mannesmann Boru Sanayi A.Ş.' },
  { id: 's2', name: 'Acme Steel Ltd' },
  { id: 's3', name: 'Acme Castings Ltd' },
]
const ask = (q: string) =>
  parseByKeywords(q, {
    vocabulary: VOCAB,
    suppliers: SUPPLIERS,
    ownName: 'Midland Precision Ltd',
    today: TODAY,
  })

describe('the subject', () => {
  it.each([
    [
      'How much electricity did we use in March 2026?',
      {
        domain: 'ENERGY',
        documentTypes: ['ELECTRICITY_BILL'],
        periodStart: '2026-03-01',
        periodEnd: '2026-03-31',
        queryType: 'entity',
      },
    ],
    [
      'show me gas for Q1 2026',
      { domain: 'ENERGY', documentTypes: ['GAS_BILL'], periodStart: '2026-01-01', periodEnd: '2026-03-31' },
    ],
    [
      'Show me our energy records for 2026',
      { domain: 'ENERGY', periodStart: '2026-01-01', periodEnd: '2026-12-31' },
    ],
    [
      'diesel we bought last year',
      {
        domain: 'ENERGY',
        documentTypes: ['FUEL_RECEIPT'],
        periodStart: '2025-01-01',
        periodEnd: '2025-12-31',
      },
    ],
    [
      'Show verified waste records for last year',
      { domain: 'WASTE_AND_WATER', documentTypes: ['WASTE_RECORD'], trustTier: 'A' },
    ],
    [
      'water used this quarter',
      { documentTypes: ['WATER_RECORD'], periodStart: '2026-10-01', periodEnd: '2026-12-31' },
    ],
    [
      'customs declarations from last month',
      {
        domain: 'COMPLIANCE',
        documentTypes: ['CUSTOMS_DECLARATION'],
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
      },
    ],
    [
      'freight in the last 3 months',
      { domain: 'LOGISTICS', periodStart: '2026-08-29', periodEnd: '2026-11-29' },
    ],
  ])('%s', (q, want) => expect(ask(q)).toMatchObject(want))

  it('leaves the subject open when none is named', () => {
    const p = ask('What did we record in 2026?')!
    expect(p.domain).toBeUndefined()
    expect(p.documentTypes).toBeUndefined()
    expect(p).toMatchObject({ queryType: 'entity', periodStart: '2026-01-01' })
  })

  it('searches the area, not one document, when two subjects are named', () => {
    expect(ask('electricity and gas in 2026')).toMatchObject({
      domain: 'ENERGY',
      documentTypes: ['ELECTRICITY_BILL', 'GAS_BILL'],
    })
    const mixed = ask('electricity and waste in 2026')!
    expect(mixed.domain).toBeUndefined()
    expect(mixed.documentTypes).toEqual(['ELECTRICITY_BILL', 'WASTE_RECORD'])
  })
})

describe('dates', () => {
  it.each([
    ['records in march', '2026-03-01', '2026-03-31'],
    ['records in December', '2025-12-01', '2025-12-31'],
    ['records from January to March 2026', '2026-01-01', '2026-03-31'],
    ['records between 01/02/2026 and 15/02/2026', '2026-02-01', '2026-02-15'],
    ['records for Q4', '2026-10-01', '2026-12-31'],
    ['records for the second quarter of 2025', '2025-04-01', '2025-06-30'],
    ['records last quarter', '2026-07-01', '2026-09-30'],
    ['records this month', '2026-11-01', '2026-11-30'],
    ['records in February 2028', '2028-02-01', '2028-02-29'],
    ['records from 2024 to 2025', '2024-01-01', '2025-12-31'],
  ])('%s', (q, start, end) => expect(ask(q)).toMatchObject({ periodStart: start, periodEnd: end }))

  it('reads one-sided periods', () => {
    expect(ask('records since 2025')).toMatchObject({ periodStart: '2025-01-01' })
    expect(ask('records since 2025')!.periodEnd).toBeUndefined()
    expect(ask('energy before 2026')).toMatchObject({ periodEnd: '2025-12-31' })
    expect(ask('energy before 2026')!.periodStart).toBeUndefined()
    expect(ask('energy after March 2026')).toMatchObject({ periodStart: '2026-04-01' })
  })

  it('does not read the word may as a month', () => {
    expect(ask('may I see our energy records')!.periodStart).toBeUndefined()
    expect(ask('energy in May')).toMatchObject({ periodStart: '2026-05-01' })
  })
})

describe('the kind of question', () => {
  it.each([
    ['What data is missing?', 'gap'],
    ['what have our suppliers not submitted', 'gap'],
    ['how has our gas changed over time', 'historical'],
    ['energy trend for 2026', 'historical'],
    ['energy from our suppliers', 'supply_chain'],
    ['our energy', 'entity'],
  ])('%s is %s', (q, type) => expect(ask(q)!.queryType).toBe(type))

  it.each([
    'total gas use in 2026',
    'average electricity',
    'what is our carbon intensity',
    'energy per tonne',
    'what percentage of waste was recycled',
  ])('says %s is a calculation', q => expect(ask(q)!.isCalculation).toBe(true))
  it('does not call an ordinary question one', () => {
    expect(ask('How much electricity did we use in March 2026?')!.isCalculation).toBe(false)
  })
})

describe('suppliers', () => {
  it('finds an authorised supplier by name or by its distinctive word', () => {
    expect(ask('energy from Acme Steel Ltd')).toMatchObject({
      queryType: 'supply_chain',
      supplierEntityId: 's2',
    })
    expect(ask("what is borusan's energy")).toMatchObject({
      supplierEntityId: 's1',
      queryType: 'supply_chain',
    })
    expect(ask('What data is missing from Borusan?')).toMatchObject({
      queryType: 'gap',
      supplierEntityId: 's1',
    })
  })

  it('does not choose between two suppliers, or widen to everyone', () => {
    const p = ask('energy from Acme')!
    expect(p.supplierEntityId).toBeUndefined()
    expect(p.supplierName).toBe('Acme')
  })

  it('reports a supplier it does not know, instead of answering about someone else', () => {
    expect(ask("Brighton Metals' energy")).toMatchObject({
      supplierName: 'Brighton Metals',
      queryType: 'supply_chain',
    })
    expect(ask('energy from Brighton Metals for 2026')).toMatchObject({
      supplierName: 'Brighton Metals',
      periodStart: '2026-01-01',
    })
  })

  it('does not take the company itself, a month or a document for a supplier', () => {
    expect(ask('Midland Precision energy in March')!.supplierName).toBeUndefined()
    expect(ask('Energy from January')!.supplierName).toBeUndefined()
    expect(ask('Show CBAM and REGO records')!.supplierName).toBeUndefined()
  })
})

describe('what it does not understand', () => {
  it.each([
    'Was the spring worse than usual on the power side?',
    'hello',
    'tell me a joke about kittens',
    'energy excluding gas',
    'all energy except electricity',
  ])('%s', q => expect(ask(q)).toBeNull())

  it('says which words it left out', () => {
    const p = ask('our purple electricity in 2026')!
    expect(p.ignored).toEqual(['purple'])
  })

  it('never reads "not verified" as verified', () => {
    for (const q of ['records that are not verified', 'unverified records', 'non-verified energy']) {
      const p = ask(q)
      expect(p?.trustTier).not.toBe('A')
    }
  })
})

it('understands every question the page suggests', () => {
  for (const domain of Object.keys(DOMAIN_LABELS)) {
    const suggestions = [
      ...buildQuerySuggestions({ domains: [domain], latestYear: 2026 }),
      ...buildQuerySuggestions({ domains: [], latestYear: null }),
    ]
    for (const q of suggestions) {
      const p = ask(q)
      expect([q, p?.ignored, p?.supplierName]).toEqual([q, [], undefined])
    }
    expect(ask(suggestions[0])!.domain).toBe(domain)
  }
})
