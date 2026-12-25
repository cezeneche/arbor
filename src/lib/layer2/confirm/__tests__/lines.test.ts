// Refocus 4E.1: a document's lines, each saved as its own event with its
// description and its quantity, and the text of its own row as its source.
import { parseLineItems, planLineItems } from '../lines'

const DELIVERY = JSON.stringify([
  { description: 'Welded tube 48.3 x 3.2 S235', quantity: '12', unit: 'bundles' },
  { description: 'Welded tube 60.3 x 3.6 S235', quantity: '6.75', unit: 'MT' },
  { description: 'End caps 48mm', quantity: '4,000', unit: 'pcs' },
  { description: 'Packing timber (returnable)', quantity: '310', unit: 'lbs' },
])
const SOURCE = [
  'Pos | Goods | Quantity | UoM',
  '1 | Welded tube 48.3 x 3.2 S235 | 12 | bundles',
  '2 | Welded tube 60.3 x 3.6 S235 | 6.75 | MT',
  '3 | End caps 48mm | 4,000 | pcs',
  '4 | Packing timber (returnable) | 310 | lbs',
].join('\n')
const day = { start: new Date('2026-03-18T00:00:00Z'), end: new Date('2026-03-18T00:00:00Z') }

const plan = (over: Partial<Parameters<typeof planLineItems>[0]> = {}) =>
  planLineItems({
    documentType: 'DELIVERY_NOTE',
    documentId: 'doc-1',
    identity: 'delivery:BORUSAN|DN88402',
    lines: parseLineItems(DELIVERY),
    source: SOURCE,
    readLines: parseLineItems(DELIVERY),
    period: day,
    documentTier: 'A',
    ...over,
  })

it('reads the lines the review sends, ignoring anything that is not a list of lines', () => {
  expect(parseLineItems(DELIVERY)).toHaveLength(4)
  expect(parseLineItems('not json')).toEqual([])
  expect(parseLineItems('{"a":1}')).toEqual([])
  expect(parseLineItems(undefined)).toEqual([])
})

it('makes every line of a delivery note its own event, with its description and its quantity (case 03)', () => {
  const { groups, problems } = plan()
  expect(problems).toEqual([])
  expect(groups).toHaveLength(4)
  expect(groups[1].event).toMatchObject({
    kind: 'DELIVERY_LINE',
    identity: 'delivery:BORUSAN|DN88402|line:2',
    lineIndex: 1,
  })
  expect(groups[1].facts).toEqual([
    expect.objectContaining({
      name: 'line_description',
      value: { type: 'TEXT', text: 'Welded tube 60.3 x 3.6 S235' },
    }),
  ])
  expect(groups[1].records).toEqual([
    expect.objectContaining({
      fieldName: 'quantity',
      domain: 'LOGISTICS',
      value: 6.75,
      unit: 'MT',
      periodStart: day.start,
      trustTier: 'A',
      sourceText: '2 | Welded tube 60.3 x 3.6 S235 | 6.75 | MT',
    }),
  ])
  expect(groups[2].records[0]).toMatchObject({ value: 4000, unit: 'pcs' })
})

it('saves a purchase order’s lines as quantities ordered, never added to what was received (case 10)', () => {
  const po = JSON.stringify([
    { description: 'Bright steel bar 60mm EN8', quantity: '2.4', unit: 'tonnes', unit_price: '1045.00' },
  ])
  const { groups } = plan({
    documentType: 'PURCHASE_ORDER',
    lines: parseLineItems(po),
    readLines: parseLineItems(po),
    source: null,
  })
  expect(groups[0].event.kind).toBe('PURCHASE')
  expect(groups[0].records[0]).toMatchObject({ fieldName: 'quantity_ordered', value: 2.4, unit: 'tonnes' })
  expect(groups[0].facts.map(f => f.name)).toEqual(['line_description', 'line_unit_price'])
})

it('makes a line the person changed or added Declared, with no source text', () => {
  const lines = parseLineItems(DELIVERY)
  lines[0] = { ...lines[0], quantity: '13' }
  lines.push({ description: 'Pallet', quantity: '2', unit: 'pcs' })
  const { groups } = plan({ lines })
  expect(groups[0].records[0]).toMatchObject({
    value: 13,
    trustTier: 'B',
    extractionMethod: 'MANUAL_ENTRY',
    sourceText: undefined,
  })
  expect(groups[1].records[0]).toMatchObject({ trustTier: 'A', extractionMethod: 'DOCUMENT_AI' })
  expect(groups[4].records[0]).toMatchObject({ trustTier: 'B', extractionMethod: 'MANUAL_ENTRY' })
})

it('holds back a line with a problem, saying which, without blocking the rest', () => {
  const lines = parseLineItems(DELIVERY)
  lines[0] = { ...lines[0], quantity: 'twelve' }
  lines[3] = { ...lines[3], unit: 'crates of joy' }
  const { groups, problems } = plan({ lines })
  expect(groups).toHaveLength(2)
  expect(problems).toEqual([
    { line: 1, why: 'Line 1: the quantity "twelve" is not a number.' },
    { line: 4, why: 'Line 4: arbor does not know the unit "crates of joy".' },
  ])
})

it('asks for the date when lines have quantities and the document gives none', () => {
  const { groups, problems } = plan({ period: null })
  expect(groups).toEqual([])
  expect(problems[0].why).toBe('Add the date these lines were delivered or ordered before saving.')
})

it('keeps a line with no quantity as an event with its description', () => {
  const lines = parseLineItems(JSON.stringify([{ description: 'Delivery charge' }]))
  const { groups } = plan({ lines, readLines: lines })
  expect(groups[0].records).toEqual([])
  expect(groups[0].facts[0].name).toBe('line_description')
})
