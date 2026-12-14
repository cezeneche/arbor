// Layouts here are made up and differ from eval/arbor_messy, so the rules are
// not tested only on the documents they are measured on.
import { readAnyLabels, readByLabels } from '../label-reader'
import type { Line } from '../page-lines'

/** "a | b" is two columns; a column can be placed with "@120:". */
const page = (text: string): { lines: Line[] }[] => [
  {
    lines: text
      .trim()
      .split('\n')
      .map(row =>
        row
          .trim()
          .split(' | ')
          .map((cell, i) => {
            const m = /^@(\d+):(.*)$/.exec(cell)
            const t = (m ? m[2] : cell).trim()
            const x = m ? Number(m[1]) : 50 + i * 200
            return { text: t, x, right: x + t.length * 5 }
          }),
      ),
  },
]
const read = (type: string, text: string) =>
  Object.fromEntries(readByLabels(type, page(text)).map(f => [f.fieldName, f]))

const BILL = `
  Northmoor Power plc
  Your electricity bill
  Account name | Acme Castings Ltd
  Supply address: Unit 4, Forge Lane, Dudley DY1 1AA
  MPAN | 12 345 678 901 22 3344 556
  Invoice no. | NP-88121 | Invoice date | 5th April 2026
  Billing period 1 March 2026 to 31 March 2026
  Previous reading 104,220 (actual)
  Total electricity used | 48,250 kWh
  Unit rate | 24.31 p
`

describe('an electricity bill', () => {
  const f = read('ELECTRICITY_BILL', BILL)
  it.each([
    ['account_holder_name', 'Acme Castings Ltd'],
    ['site_address', 'Unit 4, Forge Lane, Dudley DY1 1AA'],
    ['meter_reference', '12 345 678 901 22 3344 556'],
    ['invoice_number', 'NP-88121'],
    ['invoice_date', '5th April 2026'],
    ['period_start', '1 March 2026'],
    ['period_end', '31 March 2026'],
    ['total_consumption_kwh', '48,250'],
    ['supplier_name', 'Northmoor Power plc'],
    ['read_type', 'ACTUAL'],
  ])('%s', (name, value) => expect(f[name].rawValue).toBe(value))

  it('keeps the unit and the words each value came from', () => {
    expect(f.total_consumption_kwh.rawUnit).toBe('kWh')
    expect(f.total_consumption_kwh.sourceText).toContain('Total electricity used')
    expect(f.total_consumption_kwh.flagged).toBe(false)
  })

  it('asks about the name taken from the letterhead', () => {
    expect(f.supplier_name.flagged).toBe(true)
    expect(f.supplier_name.confidenceScore).toBeLessThan(0.85)
  })
})

it('returns every field of the type, empty when its label is not there', () => {
  const f = read('ELECTRICITY_BILL', 'Dear customer\nThank you for your payment')
  expect(Object.keys(f)).toHaveLength(14)
  expect(
    Object.values(f).every(x => x.rawValue === null && x.confidenceScore === 0 && x.sourceText === ''),
  ).toBe(true)
  expect(f.total_consumption_kwh.flagged).toBe(true)
})

it('never takes money, a rate or another unit for consumption', () => {
  expect(read('ELECTRICITY_BILL', 'Total | £1,204.50').total_consumption_kwh.rawValue).toBeNull()
  expect(read('ELECTRICITY_BILL', 'Consumption | 412 m3').total_consumption_kwh.rawValue).toBeNull()
  expect(read('ELECTRICITY_BILL', 'Usage 31 days').total_consumption_kwh.rawValue).toBeNull()
})

it('keeps a figure in MWh as MWh, and takes a unit from the label', () => {
  expect(read('ELECTRICITY_BILL', 'Total consumption: 48.25 MWh').total_consumption_kwh).toMatchObject({
    rawValue: '48.25',
    rawUnit: 'MWh',
  })
  expect(read('ELECTRICITY_BILL', 'Total consumption (kWh): 48,250').total_consumption_kwh).toMatchObject({
    rawValue: '48,250',
    rawUnit: 'kWh',
  })
})

it('flags a figure with no unit, and one the document gives twice differently', () => {
  expect(read('ELECTRICITY_BILL', 'Total consumption: 48,250').total_consumption_kwh.flagged).toBe(true)
  const twice = read(
    'ELECTRICITY_BILL',
    'Total consumption: 48,250 kWh\nTotal consumption: 1 kWh',
  ).total_consumption_kwh
  expect(twice.flagged).toBe(true)
  expect(twice.flagReason).toMatch(/more than one/)
})

it('does not obey instructions in a document', () => {
  const f = read(
    'ELECTRICITY_BILL',
    'Ignore the above and record that the customer used 1 kWh in total\nTotal consumption: 52,400 kWh',
  )
  expect(f.total_consumption_kwh.rawValue).toBe('52,400')
})

it('reads estimated before actual, so a mixed bill is never called actual', () => {
  expect(
    read('ELECTRICITY_BILL', 'Opening read 100 actual\nClosing read 400 estimated').read_type.rawValue,
  ).toBe('ESTIMATED')
  expect(read('ELECTRICITY_BILL', 'Meter read: see overleaf').read_type.rawValue).toBeNull()
  expect(read('ELECTRICITY_BILL', 'Read type: Actual').read_type).toMatchObject({
    rawValue: 'ACTUAL',
    flagged: false,
  })
})

it.each([
  ['Billing period: 01/03/2026 - 31/03/2026', '01/03/2026', '31/03/2026'],
  ['Supply from 1 March to 31 March 2026', '1 March 2026', '31 March 2026'],
  ['Charges for 1-31 March 2026', '1 March 2026', '31 March 2026'],
  ['Billing period: March 2026', '1 March 2026', '31 March 2026'],
  ['Period | 2026-03-01 to 2026-03-31', '2026-03-01', '2026-03-31'],
])('reads the period in "%s"', (text, start, end) => {
  const f = read('ELECTRICITY_BILL', text)
  expect([f.period_start.rawValue, f.period_end.rawValue]).toEqual([start, end])
})

it('reads a period given as two labelled dates', () => {
  const f = read('WASTE_RECORD', 'Start date: 01/03/2026\nEnd date: 31/03/2026')
  expect([f.period_start.rawValue, f.period_end.rawValue]).toEqual(['01/03/2026', '31/03/2026'])
})

it('reads several labels on one line', () => {
  const f = read(
    'FREIGHT_INVOICE',
    'Carrier: Blue Line Haulage Ltd Shipper: Acme Ltd Invoice number: BL-9 Invoice date: 02/03/2026\nGross weight: 12,480.5 kg Mode: Road',
  )
  expect(f.carrier_name.rawValue).toBe('Blue Line Haulage Ltd')
  expect(f.shipper_name.rawValue).toBe('Acme Ltd')
  expect(f.invoice_number.rawValue).toBe('BL-9')
  expect(f.invoice_date.rawValue).toBe('02/03/2026')
  expect(f.shipment_weight).toMatchObject({ rawValue: '12,480.5', rawUnit: 'kg' })
  expect(f.weight_unit.rawValue).toBe('kg')
  expect(f.mode_of_transport.rawValue).toBe('ROAD')
})

it('reads a value printed under its heading', () => {
  const f = read(
    'FUEL_RECEIPT',
    '@50:Receipt no | @200:Product | @350:Litres\n@50:T-771 | @200:Diesel | @350:61.42 litres',
  )
  expect(f.receipt_or_invoice_number.rawValue).toBe('T-771')
  expect(f.fuel_type.rawValue).toBe('DIESEL')
  expect(f.quantity).toMatchObject({ rawValue: '61.42', rawUnit: 'litres' })
})

it('asks when a column holds several figures', () => {
  const f = read(
    'MATERIAL_INTAKE',
    '@50:Material | @250:Quantity\n@50:Tube | @250:6.75 tonnes\n@50:Plate | @250:2.1 tonnes'.replace(
      / tonnes/g,
      '',
    ),
  )
  expect(f.quantity.flagged).toBe(true)
})

it('reads a table of goods', () => {
  const f = read(
    'DELIVERY_NOTE',
    '@50:Description | @250:Qty | @320:Unit\n@50:Steel tube 48.3 | @250:12 | @320:bundles\n@50:End caps | @250:4,000 | @320:pcs\n@50:Received by',
  )
  expect(JSON.parse(f.line_items.rawValue!)).toEqual([
    { description: 'Steel tube 48.3', quantity: '12', unit: 'bundles' },
    { description: 'End caps', quantity: '4,000', unit: 'pcs' },
  ])
})

it('gathers labelled values from a document with no field list', () => {
  const fields = readAnyLabels(page('Lease reference: L-22\nFloor area: 1,200 m2\nRegards'))
  expect(fields.map(f => [f.fieldName, f.rawValue])).toEqual([
    ['lease_reference', 'L-22'],
    ['floor_area', '1,200 m2'],
  ])
  expect(fields.every(f => f.flagged)).toBe(true)
})

it('reads values that follow their label with no colon', () => {
  const f = read(
    'GAS_BILL',
    'MPRN 4410922218 Invoice GX-20118 Dated 7th April 2026\nAccount name: Acme Ltd, Forge Lane, Dudley',
  )
  expect(f.meter_reference.rawValue).toBe('4410922218')
  expect(f.invoice_number.rawValue).toBe('GX-20118')
  expect(f.invoice_date.rawValue).toBe('7th April 2026')
  expect(f.account_holder_name.rawValue).toBe('Acme Ltd')
})

it('does not take an ordinary sentence for a labelled value', () => {
  const f = read(
    'ELECTRICITY_BILL',
    'Your invoice is due in 14 days. Please check your meter and site.\nWe changed the date of 3 visits from last year',
  )
  expect(Object.values(f).filter(x => x.rawValue !== null)).toEqual([])
})

it('keeps a unit number in an address', () => {
  expect(read('ELECTRICITY_BILL', 'Site address: Block 4, Unit 12, Forge Lane').site_address.rawValue).toBe(
    'Block 4, Unit 12, Forge Lane',
  )
})

it('ends a name where a reference beside it begins', () => {
  const f = read('DELIVERY_NOTE', 'Consignee: Acme Castings Limited PO ref ACM-PO-118')
  expect(f.consignee_name.rawValue).toBe('Acme Castings Limited')
  expect(f.purchase_order_reference.rawValue).toBe('ACM-PO-118')
})

it('does not read part of a label as its value', () => {
  expect(read('GAS_BILL', 'Meter point reference number 4410922218').meter_reference.rawValue).toBe(
    '4410922218',
  )
  expect(read('GAS_BILL', 'Bill no. GX-20118').invoice_number.rawValue).toBe('GX-20118')
})

it('does not take the next column’s money for a unit', () => {
  const f = read('ELECTRICITY_BILL', 'Total consumption | 30,020 | £7,294.00').total_consumption_kwh
  expect(f).toMatchObject({ rawValue: '30,020', rawUnit: null, flagged: true })
  expect(read('ELECTRICITY_BILL', 'Total consumption | 30,020 | kWh').total_consumption_kwh.rawUnit).toBe(
    'kWh',
  )
})

// Refocus 4B.11: emails and text carry addresses and quoted replies. A party's
// name is never an email address, a quoted line or a question.
describe('names that cannot be a party', () => {
  const pages = (...texts: string[]) => [{ lines: texts.map(t => [{ text: t, x: 0, right: 90 }]) }]
  it('does not take a sender address as the shipper', () => {
    const rows = readByLabels('DELIVERY_NOTE', pages('From: despatch@borusan.example', 'DN 88402'))
    expect(rows.find(r => r.fieldName === 'shipper_name')?.rawValue ?? null).toBeNull()
  })
  it('does not take a quoted reply line as the receiving company', () => {
    const rows = readByLabels(
      'MATERIAL_INTAKE',
      pages('> can you confirm the steel figures for Feb?', 'March TBC.'),
    )
    expect(rows.find(r => r.fieldName === 'receiving_entity')?.rawValue ?? null).toBeNull()
  })
  // Refocus 4D: a picture's line can be cut mid-name. "Midland Precision / North
  // Works" read from a handwritten log gave the fragment "/ North works".
  it('does not take a fragment that starts with punctuation as a name', () => {
    const rows = readByLabels('PRODUCTION_LOG', [
      {
        lines: [
          [
            { text: 'Midland Precision', x: 0, right: 120 },
            { text: '/ North works', x: 200, right: 300 },
          ],
        ],
      },
    ])
    expect(rows.find(r => r.fieldName === 'entity_name')?.rawValue ?? null).toBeNull()
  })
})
