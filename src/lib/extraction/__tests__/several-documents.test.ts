// Refocus 4E.11: several documents in one PDF are noticed, so two bills in one
// file never become one. A long single document is not split by mistake.
import { documentsInFile } from '../several-documents'

const bill = (n: string, month: string) =>
  [
    'NORTHERN POWER LTD',
    'Electricity bill',
    `Invoice number: ${n}`,
    'Account number: 4471-220',
    `Billing period: 01/${month}/2026 to 28/${month}/2026`,
    'Total consumption: 12,400 kWh',
  ].join('\n')

test('two bills one after the other are two documents', () => {
  expect(documentsInFile([bill('INV-1001', '03'), bill('INV-1002', '04')])).toEqual({
    count: 2,
    parts: [
      { from: 1, to: 1 },
      { from: 2, to: 2 },
    ],
  })
})

test('page numbering that starts again starts a new document', () => {
  const pages = [
    'Delivery note\nPage 1 of 2\nRef: DN-1',
    'Page 2 of 2\nSigned',
    'Delivery note\nPage 1 of 1\nRef: DN-9',
  ]
  expect(documentsInFile(pages)).toEqual({
    count: 2,
    parts: [
      { from: 1, to: 2 },
      { from: 3, to: 3 },
    ],
  })
})

test('a bill over two pages, repeating its number, is one document', () => {
  const pages = [bill('INV-1001', '03'), 'Invoice number: INV-1001\nPage 2 of 2\nPayment terms: 30 days']
  expect(documentsInFile(pages)).toEqual({ count: 1, parts: [{ from: 1, to: 2 }] })
})

test('a second page with no identity of its own belongs to the first', () => {
  expect(documentsInFile([bill('INV-1001', '03'), 'Terms and conditions\nNotes']).count).toBe(1)
})

test('one page, or none, is one document', () => {
  expect(documentsInFile([bill('INV-1001', '03')]).count).toBe(1)
  expect(documentsInFile([]).count).toBe(1)
})

test('different labels on different pages are not compared', () => {
  // An order number on page 2 is not another invoice.
  const pages = [bill('INV-1001', '03'), 'Order number: PO-77\nDelivery address: Unit 4']
  expect(documentsInFile(pages).count).toBe(1)
})

test('three receipts in one scan are three', () => {
  const r = (n: string) => `FUEL RECEIPT\nReceipt no: ${n}\nDiesel 40.00 L`
  expect(documentsInFile([r('8812'), r('8813'), r('8814')]).count).toBe(3)
})

test('two bills for the same month, numbered without a colon, are two', () => {
  const bill = (inv: string, site: string) =>
    [
      'Severn Valley Energy',
      'Account holder: Midland Precision Engineering Ltd',
      `Supply address: ${site}`,
      `Invoice ${inv}`,
      'Invoice date 04/04/2026',
      'Billing period: 01/03/2026 to 31/03/2026',
    ].join('\n')
  expect(documentsInFile([bill('SVE-778120', 'North Works'), bill('SVE-778121', 'South Works')]).count).toBe(
    2,
  )
})

test('words after a label are not numbers', () => {
  const pages = [
    'Invoice SVE-1\nBill to: Acme',
    'Invoice date 05/04/2026\nBill to: Other Ltd\nInvoice total: 1,200',
  ]
  expect(documentsInFile(pages).count).toBe(1)
})

test('a number laid out beside other text on the same line still counts', () => {
  const page = (inv: string) =>
    `Severn Valley Energy\nAccount holder: Midland Precision Engineering Ltd Invoice ${inv}\nBilling period: 01/05/2026 to 31/05/2026`
  expect(documentsInFile([page('SVE-790310'), page('SVE-790311')]).count).toBe(2)
})
