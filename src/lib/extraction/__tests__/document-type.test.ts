// Refocus 4E.6: what kind of document this is, by rules, never a model. Compared
// with the person's choice; when they disagree, one plain question.
import { recogniseType, typeQuestion } from '../document-type'

// The opening lines of the free test set's documents.
const OPENINGS: [string, string, string][] = [
  [
    '01',
    'SUPPLIER_INVOICE',
    'Rheinstahl Walzwerk GmbH\nIndustriestraße 14 · 47119 Duisburg · Deutschland\nRECHNUNG\nRechnungsnummer RW-2026-0412\nMenge 4.120 kg',
  ],
  [
    '02',
    'SUPPLIER_INVOICE',
    'Black Country Bar & Section Co. INVOICE\nUnit 4, Smethwick B66 1AB · VAT GB 112 4456 09\nNo: BCB/10293',
  ],
  [
    '03',
    'DELIVERY_NOTE',
    'DELIVERY NOTE\nBorusan Mannesmann Boru Sanayi ve Ticaret A.Ş.\nDN 88213-B Despatch: 11 Mar 2026 Delivered: 18 Mar 2026',
  ],
  [
    '04',
    'CUSTOMS_DECLARATION',
    'IMPORT DECLARATION (H1) - UK CDS\nMovement Reference Number: 26GB7KQ2M4X81L9AR3\nDeclaration date: 2026-03-19',
  ],
  [
    '05',
    'CBAM_DECLARATION',
    'Declaration of embedded emissions (Reg. (EU) 2023/956)\nOperator: Tosyalı Demir Çelik San. A.Ş.\nSpecific direct embedded emissions: 0.412 tCO2e/t',
  ],
  [
    '06',
    'ELECTRICITY_BILL',
    'Severn Valley Energy\nAccount holder: Midland Precision Engineering Ltd Invoice SVE-778120\nSupply address: North Works\nMPAN 12 3456 7890 123\nTotal consumption 48,250 kWh',
  ],
  [
    '08',
    'GAS_BILL',
    'Albion Gas Supply\nCustomer: Midland Precision Engineering Ltd\nMPRN 9912345607 Invoice AG-55190\nGas used 120,500 kWh',
  ],
  [
    '09',
    'FREIGHT_INVOICE',
    'TransAnatolia Freight\nFreight invoice TAF-30077 Invoice date 07/04/2026\nShipper: Borusan Mannesmann Consignee: Midland Precision Engineering Ltd',
  ],
  [
    '10',
    'PURCHASE_ORDER',
    'PURCHASE ORDER MPE-PO-5521\nBuyer: Midland Precision Engineering Ltd Supplier: Black Country Bar and Section Company',
  ],
  [
    '11',
    'RENEWABLE_CERTIFICATE',
    'Renewable Energy Guarantee of Origin\nIssued by Ofgem Certificate R01234GBWF0326000118',
  ],
  [
    '12',
    'WASTE_RECORD',
    'Duty of Care: Waste Transfer Note WTN-60418\nProducer: Midland Precision Engineering Ltd\nWaste: steel swarf and turnings, EWC 12 01 01',
  ],
  [
    '13',
    'FUEL_RECEIPT',
    'GULF HILLTOP SERVICES\nDIESEL PUMP 4\n61.42 L @ 143.9p\nTOTAL GBP 88.38\nRCPT 004418',
  ],
  [
    '18',
    'PRODUCTION_LOG',
    'Press shop log - week 12\nMidland Precision / North Works\nBatch 2611-A stage: pressing\nMade: 14,320 pcs',
  ],
  [
    '24',
    'SUPPLIER_INVOICE',
    'BORUSAN MANNESMANN BORU SANAYİ VE TİCARET ANONİM ŞİRKETİ\nCommercial invoice BMB-26-0917 Date 12 March 2026 Incoterm FOB Gemlik',
  ],
  [
    '25',
    'MATERIAL_INTAKE',
    'MATERIAL INTAKE RECORD\nReceiving entity: Midland Precision Engineering Ltd Site: North Works\nSupplier: Borusan Manesmann (Turkey)',
  ],
]

describe('recogniseType', () => {
  it.each(OPENINGS)('case %s is a %s', (_, type, text) => {
    expect(recogniseType(text)).toMatchObject({ type, sure: true })
  })

  it('finds no kind of document arbor reads in a pub menu (case 30)', () => {
    expect(
      recogniseType(
        'The Crown Inn - Sunday Menu\nRoast beef 16.50 Nut roast 13.00 Crumble 6.50\nServing 12:00 to 18:00',
      ),
    ).toEqual({ type: null, sure: false })
  })
})

describe('typeQuestion', () => {
  it('asks nothing when the reading agrees with the person', () => {
    expect(typeQuestion('ELECTRICITY_BILL', { type: 'ELECTRICITY_BILL', sure: true })).toBeNull()
  })

  it('asks one plain question when a sure reading disagrees', () => {
    expect(typeQuestion('ELECTRICITY_BILL', { type: 'GAS_BILL', sure: true })).toEqual({
      suggested: 'GAS_BILL',
      question: 'This looks like a gas bill, not an electricity bill. Which is it?',
    })
  })

  it('says plainly when it is no kind of document arbor reads (case 30)', () => {
    expect(typeQuestion('ELECTRICITY_BILL', { type: null, sure: false })).toEqual({
      suggested: null,
      question:
        'This does not look like an electricity bill, or any document arbor reads. Check it is the right file.',
    })
  })

  // Refocus 4E.8: uploaded without choosing ("Let arbor decide").
  it('asks what it is when nothing was chosen and the reading is not sure', () => {
    expect(typeQuestion('OTHER', { type: 'DELIVERY_NOTE', sure: false })).toEqual({
      suggested: 'DELIVERY_NOTE',
      question: 'What kind of document is this? It may be a delivery note.',
    })
    expect(typeQuestion('OTHER', { type: null, sure: false })).toEqual({
      suggested: null,
      question: 'What kind of document is this? arbor could not tell.',
    })
  })

  it('asks nothing about a kind of document the rules do not know', () => {
    expect(typeQuestion('BILL_OF_MATERIALS', { type: null, sure: false })).toBeNull()
  })

  it('asks nothing when it is unsure, rather than guess', () => {
    expect(typeQuestion('SUPPLIER_INVOICE', { type: 'FREIGHT_INVOICE', sure: false })).toBeNull()
  })
})
