// Refocus 4C.4: what makes two saved documents the same thing.
//
// Supersession used to match on organisation, domain, field and period, so two
// sites' electricity bills for March were "the same" (test cases 06 and 07),
// and so were two fuel receipts from one day. An identity says what a document
// is of: a bill's meter and period, a receipt's number, an invoice's supplier
// and number. Different identities never replace each other; the same identity
// is the same thing read again, which is what a correction is.

import { documentIdentity } from '../identity'

const march = { start: new Date('2026-03-01T00:00:00Z'), end: new Date('2026-03-31T00:00:00Z') }
const april = { start: new Date('2026-04-01T00:00:00Z'), end: new Date('2026-04-30T00:00:00Z') }

const values = (o: Record<string, string>) => new Map(Object.entries(o))

describe('documentIdentity', () => {
  it('gives two sites’ bills for one month different identities (cases 06 and 07)', () => {
    const a = documentIdentity(
      'ELECTRICITY_BILL',
      values({ meter_reference: 'MPAN 12 3456 7890 123', invoice_number: 'SVE-778120' }),
      march,
    )
    const b = documentIdentity(
      'ELECTRICITY_BILL',
      values({ meter_reference: 'MPAN 12 3456 7890 999', invoice_number: 'SVE-778121' }),
      march,
    )
    expect(a?.kind).toBe('METER_PERIOD')
    expect(a?.identity).not.toBe(b?.identity)
  })

  it('gives the same meter and period the same identity however it is spaced or cased', () => {
    const a = documentIdentity('GAS_BILL', values({ meter_reference: 'mprn 7654-321' }), march)
    const b = documentIdentity('GAS_BILL', values({ meter_reference: 'MPRN 7654321' }), march)
    expect(a).toEqual(b)
  })

  it('treats the same meter in another month as another period', () => {
    const v = values({ meter_reference: 'M1' })
    expect(documentIdentity('ELECTRICITY_BILL', v, march)?.identity).not.toBe(
      documentIdentity('ELECTRICITY_BILL', v, april)?.identity,
    )
  })

  it('falls back to the bill’s own number when no meter is read', () => {
    expect(documentIdentity('ELECTRICITY_BILL', values({ invoice_number: 'SVE-778120' }), march)).toEqual({
      kind: 'METER_PERIOD',
      identity: 'bill:SVE778120',
    })
  })

  it('gives two fuel receipts from one day different identities', () => {
    const day = { start: new Date('2026-04-05T00:00:00Z'), end: new Date('2026-04-05T00:00:00Z') }
    const a = documentIdentity('FUEL_RECEIPT', values({ receipt_or_invoice_number: '004418' }), day)
    const b = documentIdentity('FUEL_RECEIPT', values({ receipt_or_invoice_number: '004419' }), day)
    expect(a?.kind).toBe('PURCHASE')
    expect(a?.identity).not.toBe(b?.identity)
  })

  it('keeps two suppliers’ invoices with the same number apart', () => {
    const a = documentIdentity(
      'SUPPLIER_INVOICE',
      values({ invoice_number: 'INV-001', supplier_name: 'Borusan Mannesmann' }),
      march,
    )
    const b = documentIdentity(
      'SUPPLIER_INVOICE',
      values({ invoice_number: 'INV-001', supplier_name: 'Tata Steel' }),
      march,
    )
    expect(a?.identity).not.toBe(b?.identity)
  })

  it.each([
    ['DELIVERY_NOTE', 'delivery_note_reference', 'DELIVERY_LINE'],
    ['MATERIAL_INTAKE', 'delivery_note_reference', 'DELIVERY_LINE'],
    ['PURCHASE_ORDER', 'po_number', 'PURCHASE'],
    ['FREIGHT_INVOICE', 'invoice_number', 'PURCHASE'],
    ['WASTE_RECORD', 'record_reference', 'OTHER'],
    ['WATER_RECORD', 'meter_reference', 'METER_PERIOD'],
    ['PRODUCTION_LOG', 'log_or_batch_reference', 'OTHER'],
  ])('%s is identified by %s', (type, field, kind) => {
    expect(documentIdentity(type, values({ [field]: 'REF-1' }), march)?.kind).toBe(kind)
  })

  it('has none when nothing identifies the document, so today’s rule applies', () => {
    expect(documentIdentity('ELECTRICITY_BILL', values({ total_consumption_kwh: '100' }), march)).toBeNull()
    expect(documentIdentity('SUPPLIER_INVOICE', values({ invoice_number: '  ' }), march)).toBeNull()
  })

  it('has none for customs and CBAM documents, whose goods lines are positional (4E.1)', () => {
    expect(
      documentIdentity('CUSTOMS_DECLARATION', values({ declaration_reference: 'MRN1' }), march),
    ).toBeNull()
    expect(documentIdentity('CBAM_DECLARATION', values({ supporting_data_reference: 'X' }), march)).toBeNull()
  })
})

// Refocus 4C.5: documents with no figure are identified too, so a certificate
// saved twice is caught (the admissibility rule: a repeated certificate number
// is double counting).
describe('documentIdentity for documents with no figure', () => {
  it.each([
    'RENEWABLE_CERTIFICATE',
    'ENVIRONMENTAL_CERTIFICATE',
    'PRODUCT_CERTIFICATE',
    'LAND_USE_CERTIFICATE',
  ])('identifies a %s by its number alone, whatever the type', type => {
    expect(documentIdentity(type, values({ certificate_number: 'rego r0001-2026' }), march)).toEqual({
      kind: 'OTHER',
      identity: 'certificate:REGOR00012026',
    })
  })

  it('identifies a chain of custody, a bill of lading and an audit report by their references', () => {
    expect(
      documentIdentity('CHAIN_OF_CUSTODY', values({ document_reference: 'COC-1' }), march)?.identity,
    ).toBe('custody:COC1')
    expect(
      documentIdentity('BILL_OF_LADING', values({ bill_of_lading_number: 'BL 9' }), march)?.identity,
    ).toBe('lading:BL9')
    expect(documentIdentity('AUDIT_REPORT', values({ report_reference: 'AR-2' }), march)?.identity).toBe(
      'audit:AR2',
    )
  })

  it('identifies a bill of materials by its product and version, and needs both', () => {
    expect(
      documentIdentity('BILL_OF_MATERIALS', values({ product_type: 'Pipe 60mm', bom_version: 'v3' }), march)
        ?.identity,
    ).toBe('bom:PIPE60MM|V3')
    expect(documentIdentity('BILL_OF_MATERIALS', values({ product_type: 'Pipe 60mm' }), march)).toBeNull()
  })
})
