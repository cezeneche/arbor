// Refocus 1.5: the toolkit for the real-document set. The documents and the
// answers stay outside the repository; these tests cover the decisions the
// tools make about them, with no files involved.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  DOCUMENT_KINDS,
  baseline,
  answersTemplate,
  casesFromAnswers,
  compareAnswers,
  formatOf,
  isHeldBack,
  parseCsv,
  register,
  toCsv,
} from '../real-set'

const sha = (c: string) => c.repeat(64)

describe('the held-back half', () => {
  it('is decided by the file’s own content, so adding files never moves one', () => {
    expect(isHeldBack(sha('0'))).toBe(true)
    expect(isHeldBack(sha('1'))).toBe(false)
    expect(isHeldBack(sha('2'))).toBe(true)
    expect(isHeldBack(sha('f'))).toBe(false)
  })
})

describe('register', () => {
  const file = (name: string, c: string, kind = 'pdf') => ({ name, sha256: sha(c), bytes: 100, kind })

  it('numbers new documents in order, and keeps every earlier number', () => {
    const first = register([], [file('bill.pdf', 'a'), file('receipt.jpg', 'b', 'jpeg')])
    expect(first.documents.map(d => [d.id, d.name])).toEqual([
      ['01', 'bill.pdf'],
      ['02', 'receipt.jpg'],
    ])
    const second = register(first.documents, [
      file('receipt.jpg', 'b', 'jpeg'),
      file('sheet.xlsx', 'c', 'xlsx'),
    ])
    expect(second.documents.map(d => [d.id, d.name])).toEqual([
      ['01', 'bill.pdf'],
      ['02', 'receipt.jpg'],
      ['03', 'sheet.xlsx'],
    ])
    expect(second.added).toEqual(['03'])
  })

  it('keeps the two halves within one of each other, and never moves a document', () => {
    // Every fingerprint here alone would say "held back".
    const many = ['0', '2', '4', '6', '8', 'a', 'c'].map((c, i) => file(`d${i}.pdf`, c))
    const first = register([], many.slice(0, 4))
    expect(first.documents.map(d => d.heldBack)).toEqual([true, false, true, false])
    const second = register(first.documents, many)
    expect(second.documents.slice(0, 4).map(d => d.heldBack)).toEqual([true, false, true, false])
    const held = second.documents.filter(d => d.heldBack).length
    expect(Math.abs(held - (second.documents.length - held))).toBeLessThanOrEqual(1)
  })

  it('names a second copy of the same file, and does not number it again', () => {
    const r = register([], [file('bill.pdf', 'a'), file('bill copy.pdf', 'a')])
    expect(r.documents).toHaveLength(1)
    expect(r.repeats).toEqual([{ name: 'bill copy.pdf', sameAs: '01' }])
  })

  it('lists a file Arbor cannot read, without numbering it', () => {
    const r = register(
      [],
      [{ name: 'notes.pages', sha256: sha('d'), bytes: 5, refused: 'not a kind Arbor reads' }],
    )
    expect(r.documents).toEqual([])
    expect(r.refused).toEqual([{ name: 'notes.pages', reason: 'not a kind Arbor reads' }])
  })
})

describe('formatOf', () => {
  it.each([
    ['pdf', 'PDF'],
    ['jpeg', 'photo'],
    ['heic', 'photo'],
    ['xlsx', 'spreadsheet'],
    ['csv', 'spreadsheet'],
    ['eml', 'email or text'],
    ['docx', 'email or text'],
    ['xml', 'export'],
    ['dbf', 'export'],
  ])('%s is reported as %s', (kind, format) => expect(formatOf(kind)).toBe(format))
})

describe('CSV', () => {
  it('reads back what it writes, commas, quotes and line breaks included', () => {
    const rows = [
      ['id', 'supplier'],
      ['01', 'Smith, Jones & "Co"\nLtd'],
    ]
    expect(parseCsv(toCsv(rows))).toEqual(rows)
  })

  it('reads a sheet saved by Excel, with a byte-order mark and Windows line ends', () => {
    expect(parseCsv('\uFEFFid,unit\r\n01,kg\r\n')).toEqual([
      ['id', 'unit'],
      ['01', 'kg'],
    ])
  })
})

describe('the answer sheet', () => {
  const docs = [
    { id: '01', name: 'bill.pdf', kind: 'pdf', heldBack: true },
    { id: '02', name: 'receipt.jpg', kind: 'jpeg', heldBack: false },
  ]

  it('starts with one row per document, its number, file and half filled in', () => {
    const rows = parseCsv(answersTemplate(docs))
    expect(rows[0].slice(0, 4)).toEqual(['id', 'file', 'held_back', 'document_kind'])
    expect(rows.slice(1).map(r => r.slice(0, 3))).toEqual([
      ['01', 'bill.pdf', 'yes'],
      ['02', 'receipt.jpg', 'no'],
    ])
  })

  it('keeps the answers already typed when documents are added', () => {
    const typed = answersTemplate(docs.slice(0, 1)).replace(
      '01,bill.pdf,yes,',
      '01,bill.pdf,yes,ELECTRICITY_BILL',
    )
    const rows = parseCsv(answersTemplate(docs, typed))
    expect(rows[1][3]).toBe('ELECTRICITY_BILL')
    expect(rows[2].slice(0, 2)).toEqual(['02', 'receipt.jpg'])
  })
})

const header =
  'id,file,held_back,document_kind,good_or_bad,why_bad,supplier,reference,date,period_start,period_end,product,quantity,unit,notes'
const sheet = (...lines: string[]) => [header, ...lines].join('\n')
const docs = [
  { id: '01', name: 'bill.pdf', kind: 'pdf', heldBack: true },
  { id: '02', name: 'receipt.jpg', kind: 'jpeg', heldBack: false },
  { id: '03', name: 'blank.png', kind: 'png', heldBack: false },
]

describe('casesFromAnswers', () => {
  it('builds one case per document, its lines from every row of it', () => {
    const { cases, problems } = casesFromAnswers(
      sheet(
        '01,bill.pdf,yes,ELECTRICITY_BILL,good,,Octopus Energy,INV-1,,01/03/2026,31/03/2026,electricity,"1,234.5",kWh,',
        '02,receipt.jpg,no,FUEL_RECEIPT,good,,Shell,,2026-04-02,,,diesel,41.2,litres,',
        '02,receipt.jpg,no,,,,,,,,,AdBlue,5,litres,',
        '03,blank.png,no,OTHER,bad,a blank page,,,,,,,,,',
      ),
      docs,
    )
    expect(problems).toEqual([])
    expect(cases).toEqual([
      {
        id: '01',
        file: '01_bill.pdf',
        type: 'ELECTRICITY_BILL',
        kind: 'good',
        format: 'PDF',
        heldBack: true,
        supplier: ['Octopus Energy'],
        ref: 'INV-1',
        period: ['2026-03-01', '2026-03-31'],
        lines: [{ product: 'electricity', qty: 1234.5, unit: 'kwh' }],
      },
      {
        id: '02',
        file: '02_receipt.jpg',
        type: 'FUEL_RECEIPT',
        kind: 'good',
        format: 'photo',
        heldBack: false,
        supplier: ['Shell'],
        date: '2026-04-02',
        lines: [
          { product: 'diesel', qty: 41.2, unit: 'litres' },
          { product: 'AdBlue', qty: 5, unit: 'litres' },
        ],
      },
      {
        id: '03',
        file: '03_blank.png',
        type: 'OTHER',
        kind: 'bad',
        format: 'photo',
        heldBack: false,
        why: 'a blank page',
      },
    ])
  })

  it('names every problem in plain words, with the document and row', () => {
    const { problems } = casesFromAnswers(
      sheet(
        '01,bill.pdf,yes,BILLS,good,,,,31/02/2026,,,,12,stone,',
        '02,receipt.jpg,no,FUEL_RECEIPT,maybe,,,,,,,,,,',
        '09,ghost.pdf,no,OTHER,good,,,,,,,,,,',
      ),
      docs,
    )
    expect(problems).toEqual([
      'row 2 (document 01): "BILLS" is not a kind of document Arbor knows',
      'row 2 (document 01): "31/02/2026" is not a date',
      'row 2 (document 01): "stone" is not a unit the scorer knows (use one of kg, tonnes, lbs, kwh, mwh, litres, m3, pcs, bundles)',
      'row 3 (document 02): good_or_bad must be "good" or "bad", not "maybe"',
      'row 4: document 09 is not in the register',
      'document 03 has no answers yet',
    ])
  })
})

describe('compareAnswers', () => {
  it('counts the fields both labellers filled the same, and lists every difference', () => {
    const a = sheet(
      '01,bill.pdf,yes,ELECTRICITY_BILL,good,,Octopus Energy,INV-1,,2026-03-01,2026-03-31,electricity,1234.5,kWh,',
      '02,receipt.jpg,no,FUEL_RECEIPT,good,,Shell,,2026-04-02,,,diesel,41.2,litres,',
    )
    const b = sheet(
      '01,bill.pdf,yes,ELECTRICITY_BILL,good,,OCTOPUS ENERGY LTD,INV-1,,01/03/2026,31/03/2026,electricity,1234.50,kwh,',
      '02,receipt.jpg,no,FUEL_RECEIPT,good,,Shell,,2026-04-02,,,diesel,42.1,litres,',
    )
    const r = compareAnswers(a, b, docs.slice(0, 2))
    expect(r.differences).toEqual([
      { id: '01', field: 'supplier', first: 'Octopus Energy', second: 'OCTOPUS ENERGY LTD' },
      { id: '02', field: 'line', first: 'diesel 41.2 litres', second: 'diesel 42.1 litres' },
    ])
    expect(r.fields).toBe(r.agreed + 2)
    expect(r.share).toBeCloseTo(r.agreed / r.fields)
  })
})

describe('the document kinds the answer sheet accepts', () => {
  it('are exactly the kinds in the schema', () => {
    const schema = readFileSync(path.join(process.cwd(), 'prisma/schema.prisma'), 'utf8')
    const kinds = schema
      .match(/^enum DocumentType \{([^}]*)\}/m)![1]
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
    expect([...DOCUMENT_KINDS].sort()).toEqual(kinds.sort())
  })
})

describe('baseline (refocus 1.6)', () => {
  const run = [
    {
      id: '01',
      status: 'REVIEW_REQUIRED',
      ms: 4000,
      fields: [
        { flagged: true, value: '' },
        { flagged: false, value: '12' },
      ],
      confirm: { outcome: 'saved' },
    },
    {
      id: '02',
      status: 'REVIEW_REQUIRED',
      ms: 8000,
      fields: [{ flagged: true, value: null }],
      confirm: { outcome: 'refused', reason: 'nothing extracted' },
    },
    { id: '03', status: 'REJECTED_AT_UPLOAD', ms: 0, fields: [] },
    {
      id: '04',
      status: 'REVIEW_REQUIRED',
      ms: 2000,
      fields: [{ flagged: true, value: '9' }],
      confirm: { outcome: 'saved' },
    },
  ]
  const summary = {
    goodCases: 3,
    expected: 20,
    stored: 15,
    returned: 14,
    readRight: 12,
    oneSaveRight: 1,
    savedWithoutPerson: 0,
  }

  it('gives the five numbers the plan asks for, each in plain words', () => {
    expect(baseline(run, summary)).toEqual({
      documents: 4,
      reachRecord: { stored: 15, expected: 20 },
      correctionsPerDocument: 8 / 3,
      readingSeconds: { median: 4, slowest: 8 },
      refused: ['03', '02'],
      unreadable: 2,
      rightAfterOneSave: { right: 1, of: 3 },
    })
  })
})
