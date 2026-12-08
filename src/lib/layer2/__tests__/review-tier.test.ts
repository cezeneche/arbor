import { reportingPeriodEnd, reviewTier, type ReviewTierInput } from '../review-tier'

// One decision for the review screen and the confirm route (code review R1).

const rego = (expiry: string): Map<string, string | null> =>
  new Map([
    ['certificate_type', 'REGO'],
    ['issuing_body', 'Ofgem'],
    ['certificate_number', 'R-0001'],
    ['holder_name', 'Acme Steel Ltd'],
    ['vintage_year', '2025'],
    ['quantity_mwh', '120'],
    ['technology_type', 'Wind'],
    ['generation_country', 'GB'],
    ['expiry_date', expiry],
  ])

function input(expiry: string, recordPeriodEnds: string[]): ReviewTierInput {
  const extracted = rego(expiry)
  return {
    documentType: 'RENEWABLE_CERTIFICATE',
    cbam: false,
    hasExtraction: true,
    extracted,
    confirmed: new Map([...extracted].map(([k, v]) => [k, v ?? ''])),
    sourceText: new Map([...extracted].map(([k, v]) => [k, `${k}: ${v}`])),
    entityName: 'Acme Steel Ltd',
    recordPeriodEnds,
  }
}

describe('reviewTier', () => {
  const yearEnd = ['2025-12-31T23:59:59.999Z']

  it('refuses Verified to a certificate that expired before its period ended', () => {
    expect(reviewTier(input('2025-06-30', yearEnd))).toBe('B')
  })

  it('gives Verified to one valid through its period', () => {
    expect(reviewTier(input('2026-12-31', yearEnd))).toBe('A')
  })

  it('judges a CBAM document on its goods lines, and needs something read', () => {
    const cbam = { ...input('2026-12-31', yearEnd), cbam: true, documentType: 'CUSTOMS_DECLARATION' }
    expect(reviewTier({ ...cbam, confirmed: new Map() })).toBe('B')
    expect(reviewTier({ ...cbam, hasExtraction: false })).toBe('B')
  })
})

describe('reportingPeriodEnd', () => {
  it('is the latest period end, ignoring anything unparseable', () => {
    expect(reportingPeriodEnd(['2025-03-31T00:00:00Z', 'nonsense', '2025-12-31T00:00:00Z'])).toEqual(
      new Date('2025-12-31T00:00:00Z'),
    )
  })

  it('is undefined when there are no records', () => {
    expect(reportingPeriodEnd([])).toBeUndefined()
  })
})

// Refocus 4A.5: a value typed in from a document Arbor could not read has no
// text behind it, so it is saved as Declared, never Verified.
describe('figures typed in from an unreadable document', () => {
  it('are Declared on an ordinary bill', () => {
    expect(
      reviewTier({
        documentType: 'ELECTRICITY_BILL',
        cbam: false,
        hasExtraction: true,
        extracted: new Map([['total_consumption_kwh', null]]),
        confirmed: new Map([
          ['total_consumption_kwh', '1200'],
          ['account_holder_name', 'Acme Ltd'],
        ]),
        sourceText: new Map([['total_consumption_kwh', '']]),
        entityName: 'Acme Ltd',
        recordPeriodEnds: ['2026-01-31T00:00:00.000Z'],
      }),
    ).toBe('B')
  })

  it('are Declared on a customs declaration', () => {
    expect(
      reviewTier({
        documentType: 'CUSTOMS_DECLARATION',
        cbam: true,
        hasExtraction: true,
        extracted: new Map(),
        confirmed: new Map([
          ['importer_name', 'Acme Ltd'],
          ['origin_country', 'TR'],
          ['lines[0].cn_code', '73063077'],
          ['lines[0].net_mass_kg', '1200'],
        ]),
        sourceText: new Map(),
        entityName: 'Acme Ltd',
        recordPeriodEnds: ['2026-01-31T00:00:00.000Z'],
      }),
    ).toBe('B')
  })
})
