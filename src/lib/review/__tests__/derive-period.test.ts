// A record's period must be a deterministic function of the DOCUMENT, never of
// when someone happened to upload it.
//
// The production bug: a customs declaration carries no period_start/period_end,
// so the period fell back to `now - 365 days → now` at millisecond precision.
// The same declaration uploaded twice, two hours apart, produced two different
// periods. Supersession matches on exact entity+domain+fieldName+period, so it
// missed, and both records stayed active — a silent double count, which is the
// precise failure the duplication check (PRD §11.4) exists to prevent.
//
// 12 of the 20 record-producing document types have no period fields, so this
// was the majority case, not an edge case.

import { documentPeriod, missingCbamDocumentDate } from '../review-policy'

describe('documentPeriod — determinism', () => {
  it('yields the same period for the same document however long apart the uploads are', () => {
    // The regression test for the actual production defect.
    const values = { declaration_date: '2026-03-14' }
    const first = documentPeriod(values, {
      documentType: 'CUSTOMS_DECLARATION',
    })!
    const second = documentPeriod(values, {
      documentType: 'CUSTOMS_DECLARATION',
    })!

    expect(second.periodStart.getTime()).toBe(first.periodStart.getTime())
    expect(second.periodEnd.getTime()).toBe(first.periodEnd.getTime())
  })

  it('does not anchor the period to upload time when the document states a date', () => {
    const { periodStart, periodEnd } = documentPeriod(
      { declaration_date: '2026-03-14' },
      { documentType: 'CUSTOMS_DECLARATION' },
    )!
    expect(periodStart.toISOString()).toBe('2026-03-14T00:00:00.000Z')
    expect(periodEnd.toISOString()).toBe('2026-03-14T23:59:59.999Z')
  })
})

describe('documentPeriod — explicit period fields win', () => {
  it('uses period_start / period_end when both are present', () => {
    const { periodStart, periodEnd } = documentPeriod(
      { period_start: '2026-01-01', period_end: '2026-03-31' },
      { documentType: 'ELECTRICITY_BILL' },
    )!
    expect(periodStart.toISOString().slice(0, 10)).toBe('2026-01-01')
    expect(periodEnd.toISOString().slice(0, 10)).toBe('2026-03-31')
  })

  it('honours the production_period_* spelling', () => {
    const { periodStart, periodEnd } = documentPeriod(
      { production_period_start: '2025-01-01', production_period_end: '2025-12-31' },
      { documentType: 'CBAM_DECLARATION' },
    )!
    expect(periodStart.toISOString().slice(0, 10)).toBe('2025-01-01')
    expect(periodEnd.toISOString().slice(0, 10)).toBe('2025-12-31')
  })

  it('falls through to the document date when a period field is present but blank', () => {
    // The second trigger: extraction failed to read the period, and the old code
    // silently substituted upload time.
    const { periodStart } = documentPeriod(
      { period_start: '', period_end: '', invoice_date: '2026-02-09' },
      { documentType: 'SUPPLIER_INVOICE' },
    )!
    expect(periodStart.toISOString()).toBe('2026-02-09T00:00:00.000Z')
  })
})

describe('documentPeriod — per document type anchor date', () => {
  // The anchor is when the ACTIVITY happened, not when the paperwork was filed.
  const cases: [string, Record<string, string>, string][] = [
    ['FUEL_RECEIPT', { purchase_date: '2026-04-02' }, '2026-04-02'],
    ['MATERIAL_INTAKE', { delivery_date: '2026-04-03' }, '2026-04-03'],
    ['CUSTOMS_DECLARATION', { declaration_date: '2026-04-04' }, '2026-04-04'],
    ['BILL_OF_LADING', { date_of_issue: '2026-04-05' }, '2026-04-05'],
    ['SUPPLIER_INVOICE', { invoice_date: '2026-04-06' }, '2026-04-06'],
    ['CROP_YIELD_RECORD', { harvest_date: '2026-04-07' }, '2026-04-07'],
    ['FERTILISER_RECORD', { application_date: '2026-04-08' }, '2026-04-08'],
    ['LAND_USE_CERTIFICATE', { issue_date: '2026-04-09' }, '2026-04-09'],
  ]

  it.each(cases)('anchors %s to its own date field', (documentType, values, expected) => {
    const { periodStart } = documentPeriod(values, {
      documentType,
    })!
    expect(periodStart.toISOString().slice(0, 10)).toBe(expected)
  })

  it('prefers the shipment date over the invoice date on a freight invoice', () => {
    // The movement is the activity; the invoice date is when it was billed.
    const { periodStart } = documentPeriod(
      { shipment_date: '2026-04-10', invoice_date: '2026-05-20' },
      { documentType: 'FREIGHT_INVOICE' },
    )!
    expect(periodStart.toISOString().slice(0, 10)).toBe('2026-04-10')
  })
})

describe('documentPeriod — year-only documents cover the whole calendar year', () => {
  it('uses data_year on a carbon footprint report, not its publication date', () => {
    // The report's figures describe the data year. Publication is just when it
    // was written up.
    const { periodStart, periodEnd } = documentPeriod(
      { data_year: '2025', publication_date: '2026-05-01' },
      { documentType: 'CARBON_FOOTPRINT_REPORT' },
    )!
    expect(periodStart.toISOString()).toBe('2025-01-01T00:00:00.000Z')
    expect(periodEnd.toISOString()).toBe('2025-12-31T23:59:59.999Z')
  })

  it('uses reporting_year on emissions factor documentation', () => {
    const { periodStart } = documentPeriod(
      { reporting_year: '2024', publication_year: '2025' },
      { documentType: 'EMISSIONS_FACTOR_DOC' },
    )!
    expect(periodStart.toISOString()).toBe('2024-01-01T00:00:00.000Z')
  })

  it('uses vintage_year on a renewable certificate, not its expiry', () => {
    // Vintage is the generation year — the activity. Expiry is an admin deadline.
    const { periodStart } = documentPeriod(
      { vintage_year: '2025', expiry_date: '2027-01-01' },
      { documentType: 'RENEWABLE_CERTIFICATE' },
    )!
    expect(periodStart.toISOString()).toBe('2025-01-01T00:00:00.000Z')
  })
})

// Nothing in the document states a period. It used to become the last 365 days,
// so a bill was filed over a year it did not cover, and every later bill then
// "overlapped" it. A person is asked instead.
describe('documentPeriod — no answer', () => {
  it.each([
    ['nothing stated', {}],
    ['half a period', { period_start: '2026-03-01' }],
    ['an unreadable date', { declaration_date: 'not a date' }],
    ['a period that ends before it starts', { period_start: '2026-07-31', period_end: '2026-07-01' }],
  ])('%s', (_name, values) => {
    expect(
      documentPeriod(values as Record<string, string>, { documentType: 'CUSTOMS_DECLARATION' }),
    ).toBeNull()
  })
})

describe('documentPeriod — dates as documents print them', () => {
  it.each([
    [
      'ELECTRICITY_BILL',
      { period_start: '01/03/2026', period_end: '31/03/2026' },
      '2026-03-01',
      '2026-03-31',
    ],
    [
      'ELECTRICITY_BILL',
      { period_start: '1st March 2026', period_end: '31st March 2026' },
      '2026-03-01',
      '2026-03-31',
    ],
    ['FUEL_RECEIPT', { purchase_date: '05/04/2026' }, '2026-04-05', '2026-04-05'],
    ['SUPPLIER_INVOICE', { invoice_date: '14.02.2026' }, '2026-02-14', '2026-02-14'],
    ['FREIGHT_INVOICE', { shipment_date: '12/03/2026' }, '2026-03-12', '2026-03-12'],
  ])('%s %j', (documentType, values, start, end) => {
    const p = documentPeriod(values as Record<string, string>, { documentType })!
    expect(p.periodStart.toISOString().slice(0, 10)).toBe(start)
    expect(p.periodEnd.toISOString().slice(0, 10)).toBe(end)
  })
})

// A customs declaration extracted by Nucleos speaks the CBAM vocabulary, which
// has no declaration_date: the import is dated by import_date, and failing that
// the invoice. Anchoring only on declaration_date let every one fall through to
// the review date, so a March import reviewed in September landed in Q3 — and the
// CBAM case, whose quarter is this period's end, was opened for the wrong quarter.
describe('documentPeriod — CBAM-extracted customs declarations', () => {
  it('anchors on import_date', () => {
    const { periodStart, periodEnd } = documentPeriod(
      { import_date: '2026-03-14' },
      { documentType: 'CUSTOMS_DECLARATION' },
    )!
    expect(periodStart.toISOString()).toBe('2026-03-14T00:00:00.000Z')
    expect(periodEnd.toISOString()).toBe('2026-03-14T23:59:59.999Z')
  })

  it('falls back to invoice_date when there is no import date', () => {
    const { periodEnd } = documentPeriod(
      { invoice_date: '2026-03-10' },
      { documentType: 'CUSTOMS_DECLARATION' },
    )!
    expect(periodEnd.toISOString()).toBe('2026-03-10T23:59:59.999Z')
  })

  it('prefers the import date over the invoice date', () => {
    const { periodEnd } = documentPeriod(
      { invoice_date: '2026-02-27', import_date: '2026-04-02' },
      { documentType: 'CUSTOMS_DECLARATION' },
    )!
    expect(periodEnd.toISOString().slice(0, 10)).toBe('2026-04-02')
  })

  it('still honours declaration_date where the generic extractor supplied one', () => {
    const { periodEnd } = documentPeriod(
      { declaration_date: '2026-01-05', import_date: '2026-01-07' },
      { documentType: 'CUSTOMS_DECLARATION' },
    )!
    expect(periodEnd.toISOString().slice(0, 10)).toBe('2026-01-05')
  })

  it('anchors a CBAM supplier invoice on its import date before its invoice date', () => {
    const { periodEnd } = documentPeriod(
      { invoice_date: '2026-03-28', import_date: '2026-04-03' },
      { documentType: 'SUPPLIER_INVOICE' },
    )!
    expect(periodEnd.toISOString().slice(0, 10)).toBe('2026-04-03')
  })
})

// A CBAM case is filed for the quarter its period ends in, so
// an undated CBAM document was silently filed for the quarter it was reviewed
// in. documentPeriod answers only from the document; a CBAM document with no
// such answer must be given its import date before it is confirmed.
describe('documentPeriod', () => {
  it('is null when the document dates nothing', () => {
    expect(documentPeriod({ invoice_number: 'INV-1' }, { documentType: 'CUSTOMS_DECLARATION' })).toBeNull()
  })

  it('answers from an anchor date', () => {
    expect(
      documentPeriod(
        { import_date: '2026-03-14' },
        { documentType: 'CUSTOMS_DECLARATION' },
      )?.periodEnd.toISOString(),
    ).toBe('2026-03-14T23:59:59.999Z')
  })

  // A Nucleos-extracted CBAM declaration carries no production_period_*, only
  // the CBAM vocabulary's dates.
  it('dates a CBAM declaration by its import date', () => {
    expect(
      documentPeriod(
        { import_date: '2026-02-02' },
        { documentType: 'CBAM_DECLARATION' },
      )?.periodEnd.toISOString(),
    ).toBe('2026-02-02T23:59:59.999Z')
  })
})

describe('missingCbamDocumentDate', () => {
  it('is true for an undated customs declaration', () => {
    expect(missingCbamDocumentDate('CUSTOMS_DECLARATION', { invoice_date: '' })).toBe(true)
  })

  it('is false once any date the period is read from is there', () => {
    expect(missingCbamDocumentDate('CUSTOMS_DECLARATION', { invoice_date: '2026-03-01' })).toBe(false)
    expect(missingCbamDocumentDate('SUPPLIER_INVOICE', { import_date: '2026-03-01' })).toBe(false)
  })

  it('does not apply to a document that opens no case', () => {
    expect(missingCbamDocumentDate('ELECTRICITY_BILL', {})).toBe(false)
  })
})
