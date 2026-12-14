// Refocus 4C.5 and 4C.6: every confirmed value that is not a figure is kept,
// as a typed fact with its source and trust tier. Before, the save wrote only
// figures, so a delivery note, a certificate or a purchase order had nothing
// to save, and a bill's meter, invoice number and supplier were dropped.

import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'
import { factsFromConfirmed, howStored } from '../facts'

const extracted = (o: Record<string, [string, string?, number?]>) =>
  new Map(
    Object.entries(o).map(([k, [rawValue, sourceText, confidenceScore]]) => [
      k,
      { rawValue, sourceText: sourceText ?? null, confidenceScore: confidenceScore ?? 0.95 },
    ]),
  )

describe('howStored: no silent loss (4C.6)', () => {
  // The table the to-do asks for: every field of every named document type is
  // stored as a figure, stored as a typed fact, or not stored with a reason.
  const rows = Object.entries(DOCUMENT_FIELD_DEFINITIONS).flatMap(([type, defs]) =>
    defs.map(def => [type, def.name, howStored(def.name)] as const),
  )

  it.each(rows)('%s.%s is accounted for', (_, __, how) => {
    expect(['figure', 'fact', 'lines', 'not stored']).toContain(how.as)
    if (how.as === 'fact') expect(['TEXT', 'DATE', 'IDENTIFIER', 'CODE']).toContain(how.valueType)
    if (how.as === 'not stored') expect(how.reason.length).toBeGreaterThan(10)
  })

  it('keeps every compulsory field of every type', () => {
    const lost = Object.entries(DOCUMENT_FIELD_DEFINITIONS).flatMap(([type, defs]) =>
      defs
        .filter(d => d.admissibility === 'compulsory' && howStored(d.name).as === 'not stored')
        .map(d => `${type}.${d.name}`),
    )
    expect(lost).toEqual([])
  })

  it.each([
    ['total_consumption_kwh', 'figure'],
    ['invoice_number', 'IDENTIFIER'],
    ['meter_reference', 'IDENTIFIER'],
    ['certificate_number', 'IDENTIFIER'],
    ['commodity_code', 'CODE'],
    ['currency', 'CODE'],
    ['expiry_date', 'DATE'],
    ['period_start', 'DATE'],
    ['supplier_name', 'TEXT'],
    ['vintage_year', 'TEXT'],
    ['line_items', 'lines'],
  ])('%s is stored as %s', (name, expected) => {
    const how = howStored(name)
    expect(how.as === 'fact' ? how.valueType : how.as).toBe(expected)
  })

  it('does not store a goods-line field by its position: each line becomes its own event (4E.1)', () => {
    expect(howStored('lines[0].cn_code').as).toBe('not stored')
  })
})

describe('factsFromConfirmed', () => {
  it('turns a certificate into facts, Verified where the document says it', () => {
    const { facts } = factsFromConfirmed({
      confirmed: new Map([
        ['certificate_number', 'REGO-R0001-2026'],
        ['issuing_body', 'Ofgem'],
        ['expiry_date', '31/12/2027'],
        ['quantity_mwh', '120'],
      ]),
      extracted: extracted({
        certificate_number: ['REGO-R0001-2026', 'Certificate No. REGO-R0001-2026'],
        issuing_body: ['Ofgem', 'Issued by Ofgem'],
        expiry_date: ['31/12/2027', 'Valid until 31/12/2027'],
      }),
      documentTier: 'A',
    })
    expect(facts.map(f => [f.name, f.value, f.trustTier, f.extractionMethod])).toEqual([
      ['certificate_number', { type: 'IDENTIFIER', text: 'REGO-R0001-2026' }, 'A', 'DOCUMENT_AI'],
      ['issuing_body', { type: 'TEXT', text: 'Ofgem' }, 'A', 'DOCUMENT_AI'],
      ['expiry_date', { type: 'DATE', date: new Date('2027-12-31T00:00:00Z') }, 'A', 'DOCUMENT_AI'],
    ])
    expect(facts[0].sourceText).toBe('Certificate No. REGO-R0001-2026')
  })

  it('keeps a value the person typed in as Declared, with no source text', () => {
    const { facts } = factsFromConfirmed({
      confirmed: new Map([['import_date', '2026-04-14']]),
      extracted: extracted({}),
      documentTier: 'A',
    })
    expect(facts[0]).toMatchObject({
      name: 'import_date',
      trustTier: 'B',
      extractionMethod: 'MANUAL_ENTRY',
      sourceText: null,
    })
  })

  it('keeps a corrected reading Verified, with the text it was read from', () => {
    const { facts } = factsFromConfirmed({
      confirmed: new Map([['invoice_number', 'SVE-778120']]),
      extracted: extracted({ invoice_number: ['SVE-77812O', 'Invoice SVE-77812O'] }),
      documentTier: 'A',
    })
    expect(facts[0]).toMatchObject({ trustTier: 'A', sourceText: 'Invoice SVE-77812O', confidenceScore: 1 })
  })

  it('makes every fact Declared when the document is Declared', () => {
    const { facts } = factsFromConfirmed({
      confirmed: new Map([['invoice_number', 'X1']]),
      extracted: extracted({ invoice_number: ['X1', 'X1'] }),
      documentTier: 'B',
    })
    expect(facts[0].trustTier).toBe('B')
  })

  it('keeps a date it cannot read exactly as written, never guessing one', () => {
    const { facts } = factsFromConfirmed({
      confirmed: new Map([['expiry_date', 'end of next year']]),
      extracted: extracted({ expiry_date: ['end of next year', 'Expires end of next year'] }),
      documentTier: 'A',
    })
    expect(facts[0]).toMatchObject({ name: 'expiry_date', value: { type: 'TEXT', text: 'end of next year' } })
  })

  it('leaves out figures, cleared values and goods lines, and says why', () => {
    const { facts, notStored } = factsFromConfirmed({
      confirmed: new Map([
        ['total_consumption_kwh', '100'],
        ['meter_reference', ''],
        ['lines[0].cn_code', '73063077'],
      ]),
      extracted: extracted({}),
      documentTier: 'A',
    })
    expect(facts).toEqual([])
    expect(notStored.map(n => n.name)).toEqual(['lines[0].cn_code'])
  })
})
