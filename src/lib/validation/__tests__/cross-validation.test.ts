// Refocus 4F.2: checks between documents, rebuilt on what is stored: line
// figures by product (events), the references documents give each other
// (facts), and the periods bills cover. Every rule fires in a test; each result
// is in plain words; a rule that compared names nothing stores is gone.
import { crossFindings, sameReference, type DocView } from '../cross-validation'

const view = (over: Partial<DocView> & Pick<DocView, 'id' | 'type'>): DocView => ({
  fileName: `${over.id}.pdf`,
  refs: {},
  lines: [],
  figures: [],
  ...over,
})
const line = (recordId: string, productId: string, productName: string, value: number, unit = 'kg') => ({
  recordId,
  productId,
  productName,
  value,
  unit,
})
const MAR = { periodStart: new Date('2026-03-01T00:00:00Z'), periodEnd: new Date('2026-03-31T00:00:00Z') }
const fig = (recordId: string, fieldName: string, value: number, unit: string, period = MAR) => ({
  recordId,
  fieldName,
  value,
  unit,
  ...period,
})

const order = view({
  id: 'po',
  type: 'PURCHASE_ORDER',
  refs: { po_number: 'MPE-PO-5521' },
  lines: [line('po1', 'bar', 'Bright steel bar', 2400), line('po2', 'flat', 'Flat 50x10', 1850)],
})
const invoice = (bar: number) =>
  view({
    id: 'inv',
    type: 'SUPPLIER_INVOICE',
    refs: { invoice_number: 'BCB/10293', purchase_order_reference: 'MPE PO 5521' },
    lines: [line('i1', 'bar', 'Bright steel bar', bar), line('i2', 'flat', 'Flat 50x10', 1850)],
  })

describe('what was ordered', () => {
  it('an invoice within its order passes, product by product', () => {
    const found = crossFindings(invoice(2400), [order])
    expect(found.map(f => f.passed)).toEqual([true, true])
  })

  it('an invoice for more than was ordered fires, in plain words, whichever arrives first', () => {
    const late = crossFindings(invoice(2600), [order]).filter(f => !f.passed)
    expect(late).toEqual([
      expect.objectContaining({
        rule: 'ordered',
        documentAId: 'inv',
        documentBId: 'po',
        recordIds: ['i1', 'po1'],
        message:
          'Invoice BCB/10293 has 2,600 kg of Bright steel bar, more than order MPE-PO-5521 asked for (2,400 kg).',
      }),
    ])
    // The order saved after the invoice finds the same thing.
    const early = crossFindings(order, [invoice(2600)]).filter(f => !f.passed)
    expect(early.map(f => f.message)).toEqual([late[0].message])
  })

  it('a document naming another order, or a product counted in another unit, is not compared', () => {
    const other = { ...invoice(9999), refs: { purchase_order_reference: 'MPE-PO-1' } }
    expect(crossFindings(other, [order])).toEqual([])
    const counted = view({ ...invoice(0), lines: [line('i1', 'bar', 'Bright steel bar', 12, 'pcs')] })
    expect(crossFindings(counted, [order])).toEqual([])
  })
})

describe('what was delivered and received', () => {
  const note = view({
    id: 'dn',
    type: 'DELIVERY_NOTE',
    refs: { delivery_note_reference: 'DN 88213-B' },
    lines: [line('d1', 'tube', 'Welded tube', 6750)],
  })
  const intake = (kg: number) =>
    view({
      id: 'in',
      type: 'MATERIAL_INTAKE',
      refs: { delivery_note_reference: '88213-B' },
      lines: [line('m1', 'tube', 'Welded tube', kg)],
    })

  it('an intake that agrees with its delivery note passes', () => {
    expect(crossFindings(intake(6750), [note]).map(f => f.passed)).toEqual([true])
  })

  it('an intake that disagrees fires', () => {
    expect(crossFindings(intake(6000), [note])[0]).toMatchObject({
      rule: 'delivered',
      passed: false,
      message: 'Intake record received 6,000 kg of Welded tube, but delivery note DN 88213-B says 6,750 kg.',
    })
  })

  it('an intake against the invoice it names', () => {
    const inv = view({
      id: 'inv',
      type: 'SUPPLIER_INVOICE',
      refs: { invoice_number: 'BMB-26-0917' },
      lines: [line('i1', 'tube', 'Welded tube', 6750)],
    })
    const rec = view({
      id: 'in',
      type: 'MATERIAL_INTAKE',
      refs: { supplier_invoice_reference: 'BMB-26-0917' },
      lines: [line('m1', 'tube', 'Welded tube', 7500)],
    })
    expect(crossFindings(rec, [inv])[0]).toMatchObject({ rule: 'invoiced', passed: false })
  })
})

describe('renewable certificates against the bills', () => {
  const bill = (id: string, kwh: number, start: string, end: string) =>
    view({
      id,
      type: 'ELECTRICITY_BILL',
      figures: [
        fig(id, 'total_consumption_kwh', kwh * 3.6, 'mj', {
          periodStart: new Date(start),
          periodEnd: new Date(end),
        }),
      ],
    })
  const cert = (mwh: number) =>
    view({
      id: 'rego',
      type: 'RENEWABLE_CERTIFICATE',
      refs: { certificate_number: 'R01234' },
      figures: [
        fig('c1', 'quantity_mwh', mwh * 3600, 'mj', {
          periodStart: new Date('2026-01-01T00:00:00Z'),
          periodEnd: new Date('2026-02-28T00:00:00Z'),
        }),
      ],
    })
  const bills = [
    bill('jan', 40000, '2026-01-01T00:00:00Z', '2026-01-31T00:00:00Z'),
    bill('feb', 35000, '2026-02-01T00:00:00Z', '2026-02-28T00:00:00Z'),
  ]

  it('a certificate within what the bills show was used passes', () => {
    expect(crossFindings(cert(60), bills).map(f => f.passed)).toEqual([true])
  })

  it('a certificate covering more than was used fires', () => {
    expect(crossFindings(cert(80), bills)[0]).toMatchObject({
      rule: 'certificate',
      passed: false,
      recordIds: ['c1', 'jan', 'feb'],
      message:
        'Certificate R01234 covers 80,000 kWh for 1 Jan 2026 to 28 Feb 2026, more than the 75,000 kWh the bills for that time show was used.',
    })
  })

  it('is not judged when the bills do not cover the whole period', () => {
    expect(crossFindings(cert(80), [bills[0]])).toEqual([])
  })
})

describe('freight and the bill of lading', () => {
  const freight = view({
    id: 'fr',
    type: 'FREIGHT_INVOICE',
    refs: { invoice_number: 'TAF-30077', container_reference: 'TCLU 448812-0' },
    figures: [fig('f1', 'shipment_weight', 12480, 'kg')],
  })
  const lading = (kg: number) =>
    view({
      id: 'bl',
      type: 'BILL_OF_LADING',
      refs: { bill_of_lading_number: 'MSKU-1', container_numbers: 'TCLU4488120, MSCU1234567' },
      figures: [fig('b1', 'gross_weight', kg, 'kg')],
    })

  it('a gross weight within the chargeable weight passes', () => {
    expect(crossFindings(lading(12000), [freight]).map(f => f.passed)).toEqual([true])
  })

  it('a gross weight above the chargeable weight fires', () => {
    expect(crossFindings(freight, [lading(14000)])[0]).toMatchObject({
      rule: 'freight',
      passed: false,
      message:
        'Bill of lading MSKU-1 gives a gross weight of 14,000 kg, more than the 12,480 kg charged on freight invoice TAF-30077.',
    })
  })
})

it('references match as written, whatever the spacing and punctuation', () => {
  expect(sameReference('MPE-PO-5521', 'mpe po 5521')).toBe(true)
  expect(sameReference('DN 88213-B', '88213-B')).toBe(true)
  expect(sameReference('TCLU4488120, MSCU1234567', 'TCLU 448812-0')).toBe(true)
  expect(sameReference('MPE-PO-5521', 'MPE-PO-552')).toBe(false)
  expect(sameReference('', '')).toBe(false)
})
