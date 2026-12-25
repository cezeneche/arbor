// With AI switched off (the default), a document is read from its own text and
// nothing is sent to a model. What cannot be read is left for the person.
jest.mock('@/inngest/client', () => ({
  inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) },
}))
jest.mock('@/lib/notifications', () => ({ sendNotification: jest.fn() }))
const file = { base64: '', mediaType: 'application/pdf' }
jest.mock('@/lib/storage-retrieval', () => ({ fetchDocumentAsBase64: async () => file }))
const model = jest.fn()
jest.mock('@/lib/extraction/engine', () => ({
  detectLanguage: (...a: unknown[]) => model(...a),
  assessImageQuality: (...a: unknown[]) => model(...a),
  extractDocumentWithConsistency: (...a: unknown[]) => model(...a),
}))
const items = jest.fn()
jest.mock('@/lib/extraction/pdf-text', () => ({
  ...jest.requireActual('@/lib/extraction/pdf-text'),
  readPdfItems: (...a: unknown[]) => items(...a),
}))
// The picture engine is tested on real pictures in src/lib/extraction; here a
// picture is one it finds nothing in (refocus 4D).
jest.mock('@/lib/extraction/ocr', () => ({
  ...jest.requireActual('@/lib/extraction/ocr'),
  ocrImage: async () => ({ words: [], lines: [], width: 0, height: 0 }),
}))
const webhooks: { entityId: string; event: string; data: Record<string, unknown> }[] = []
jest.mock('@/lib/webhooks/dispatch', () => ({
  dispatchWebhook: async (entityId: string, event: string, data: Record<string, unknown>) => {
    webhooks.push({ entityId, event, data })
  },
}))
const nucleos = jest.fn()
jest.mock('@/lib/nucleos/extraction-client', () => ({
  extractCbamFields: (...a: unknown[]) => nucleos(...a),
}))
const create = jest.fn()
const documentUpdate = jest.fn()
const jobUpdate = jest.fn()
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: {
      findUniqueOrThrow: async () => ({ blobUrl: 'x' }),
      update: (a: unknown) => documentUpdate(a),
    },
    extractionJob: { create: async () => ({ id: 'job1' }), update: (a: unknown) => jobUpdate(a) },
    entity: { findUnique: async () => ({ cbamJurisdiction: 'UK' }) },
    dataRecord: { create: (a: unknown) => create(a), findMany: async () => [] },
    layoutMapping: { findFirst: async () => remembered.value },
  },
}))
const remembered = { value: null as { columns: unknown } | null }

const cbamOn = { value: true }
jest.mock('@/lib/switches', () => {
  const actual = jest.requireActual('@/lib/switches')
  return {
    ...actual,
    parkedFor: (path: string) => (path === '/cbam' && !cbamOn.value ? { name: 'cbam' } : null),
  }
})

import { extractDocumentFunction } from '../extract-document'
import { LABEL_READER_VERSION } from '@/lib/extraction/extractor-version'
import { UnreadablePdfError } from '@/lib/extraction/pdf-text'

const fn = extractDocumentFunction as unknown as {
  handler: (a: unknown) => Promise<{ success: boolean; reason?: string }>
}
const run = (documentType: string) =>
  fn.handler({
    event: { data: { documentId: 'd', entityId: 'e', entityName: 'Acme Ltd', documentType } },
    step: { run: async (_: string, f: () => unknown) => f() },
  })
const pdf = (...pages: string[][]) =>
  items.mockResolvedValue({
    pageCount: pages.length,
    pages: pages.map(lines =>
      lines.map((text, i) => ({ text, x: 50, y: 20 + i * 20, width: text.length * 5, height: 10 })),
    ),
  })
const saved = () => jobUpdate.mock.calls.at(-1)![0].data
const field = (name: string) =>
  saved().extractedFields.create.find((f: { fieldName: string }) => f.fieldName === name)

beforeEach(() => {
  ;[model, items, nucleos, create, documentUpdate, jobUpdate].forEach(m => m.mockReset())
  webhooks.length = 0
  file.mediaType = 'application/pdf'
  delete process.env.AI_CALLS
  cbamOn.value = true
})
afterEach(() => expect(model).not.toHaveBeenCalled())

it('reads a bill by its labels and leaves it for a person', async () => {
  pdf([
    'Account holder: Acme Ltd',
    'Total consumption: 48,250 kWh',
    'Billing period: 01/03/2026 to 31/03/2026',
  ])
  expect((await run('ELECTRICITY_BILL')).success).toBe(true)
  expect(field('total_consumption_kwh')).toMatchObject({
    rawValue: '48,250',
    rawUnit: 'kWh',
    sourceText: 'Total consumption: 48,250 kWh',
  })
  expect(field('invoice_number')).toMatchObject({ rawValue: null, confidenceScore: 0 })
  expect(saved()).toMatchObject({
    status: 'COMPLETE',
    extractorVersion: LABEL_READER_VERSION,
    imageQualityScore: null,
    truncated: false,
  })
  expect(documentUpdate.mock.calls.at(-1)![0].data.status).toBe('REVIEW_REQUIRED')
  expect(create).not.toHaveBeenCalled()
})

it('gives a photo of a bill empty fields to fill in, and does not reject it', async () => {
  file.mediaType = 'image/jpeg'
  expect((await run('ELECTRICITY_BILL')).success).toBe(true)
  expect(items).not.toHaveBeenCalled()
  expect(saved().extractedFields.create.every((f: { rawValue: unknown }) => f.rawValue === null)).toBe(true)
  expect(documentUpdate.mock.calls.at(-1)![0].data.status).toBe('REVIEW_REQUIRED')
})

it('sends Nucleos the text a customs declaration carries', async () => {
  pdf(['IMPORT DECLARATION', 'Commodity code: 7306 30 77 80'], ['Net mass (kg): 12 200.000'])
  nucleos.mockResolvedValue({
    document_id: 'd',
    flags: [],
    engine: { engine_version: '9' },
    fields: [],
    goods_lines: [],
  })
  await run('CUSTOMS_DECLARATION')
  expect(nucleos.mock.calls[0][0]).toMatchObject({
    text: 'IMPORT DECLARATION\nCommodity code: 7306 30 77 80\n\nNet mass (kg): 12 200.000',
    ocr_quality: { engine: 'pdf-text', truncated: false },
  })
})

it('says which pages of a customs declaration it could not read', async () => {
  pdf(['IMPORT DECLARATION', 'Commodity code: 7306 30 77 80'], [])
  nucleos.mockResolvedValue({
    document_id: 'd',
    flags: [],
    engine: { engine_version: '9' },
    fields: [],
    goods_lines: [],
  })
  await run('CUSTOMS_DECLARATION')
  expect(nucleos.mock.calls[0][0].ocr_quality).toMatchObject({
    truncated: true,
    truncation_reason: 'Page 2 could not be read.',
  })
})

it.each([
  ['a scan', () => pdf([]), /photo or scan/],
  ['a locked PDF', () => items.mockRejectedValue(new UnreadablePdfError(true)), /password/],
  ['a broken PDF', () => items.mockRejectedValue(new UnreadablePdfError(false)), /could not be opened/],
])('does not present %s of a customs declaration as an empty one', async (_, given, message) => {
  given()
  expect(await run('CUSTOMS_DECLARATION')).toEqual({ success: false, reason: 'unreadable' })
  expect(nucleos).not.toHaveBeenCalled()
  expect(saved()).toMatchObject({ status: 'FAILED', errorMessage: expect.stringMatching(message) })
  expect(documentUpdate.mock.calls.at(-1)![0].data.status).toBe('REVIEW_REQUIRED')
})

it('records that only part of a long document was read', async () => {
  items.mockResolvedValue({
    pageCount: 31,
    pages: [[{ text: 'Total consumption: 48,250 kWh', x: 50, y: 20, width: 140, height: 10 }]],
  })
  await run('ELECTRICITY_BILL')
  expect(saved()).toMatchObject({
    truncated: true,
    truncationReason: 'Only the first 1 of 31 pages were read.',
  })
})

it('leaves a reading that failed for another reason to be retried', async () => {
  items.mockRejectedValue(new Error('out of memory'))
  await expect(run('ELECTRICITY_BILL')).rejects.toThrow('out of memory')
})

// Refocus 2.2: with CBAM switched off, arbor reads customs declarations and
// supplier invoices itself, in the goods-line names review already uses.
describe('a customs declaration with CBAM switched off', () => {
  const declaration = [
    'Movement Reference Number: 26GB7KQ2M4X81L9AR3',
    'Declaration date: 2026-03-19',
    'Importer: MIDLAND PRECISION ENGINEERING LTD EORI: GB417283950000',
    'Commodity code: 7306 30 77 80',
    'Description: Welded circular tubes',
    'Country of origin: TR Gross mass (kg): 12 480.500 Net mass (kg): 12 200.000',
  ]

  it('is read by arbor, never sent to Nucleos, and marked as read by arbor', async () => {
    cbamOn.value = false
    pdf(declaration)
    expect((await run('CUSTOMS_DECLARATION')).success).toBe(true)
    expect(nucleos).not.toHaveBeenCalled()
    expect(field('lines[0].net_mass_kg')).toMatchObject({ rawValue: '12200', rawUnit: 'kg' })
    expect(field('entry_reference').rawValue).toBe('26GB7KQ2M4X81L9AR3')
    expect(saved().extractorVersion).toBe(`${LABEL_READER_VERSION}+arbor-goods-lines:v1`)
    expect(saved().extractorVersion).not.toMatch(/nucleos/)
  })

  it('still goes to Nucleos while CBAM is on', async () => {
    nucleos.mockResolvedValue({
      document_id: 'd',
      fields: [],
      lines: [],
      flags: [],
      engine: { engine_version: '1' },
    })
    pdf(declaration)
    await run('CUSTOMS_DECLARATION')
    expect(nucleos).toHaveBeenCalled()
  })
})

// Refocus 4A.5: a document arbor cannot read is never a dead end. The person
// types the figures in beside it; they are saved as Declared, against it.
describe('a document arbor cannot read', () => {
  it('gives an unreadable customs declaration empty goods-line fields to type into, and says why', async () => {
    cbamOn.value = false
    pdf([])
    expect(await run('CUSTOMS_DECLARATION')).toMatchObject({ success: true })
    expect(nucleos).not.toHaveBeenCalled()
    expect(saved()).toMatchObject({
      status: 'COMPLETE',
      errorMessage: expect.stringMatching(/photo or scan.*Type the figures in from the document/),
    })
    expect(field('lines[0].net_mass_kg')).toMatchObject({ rawValue: null, rawUnit: 'kg' })
    expect(field('lines[0].cn_code')).toMatchObject({ rawValue: null })
    expect(field('import_date')).toMatchObject({ rawValue: null })
  })

  it('says why an ordinary document came back empty, so the person knows to type', async () => {
    pdf([])
    expect((await run('ELECTRICITY_BILL')).success).toBe(true)
    expect(saved()).toMatchObject({
      status: 'COMPLETE',
      errorMessage: expect.stringMatching(/photo or scan.*Type the figures in from the document/),
    })
    expect(field('total_consumption_kwh')).toMatchObject({ rawValue: null })
  })
})

// Refocus 4B.6: a spreadsheet is read cell by cell, its layout and suggested
// columns kept on the job for the person to confirm. Nothing is saved yet.
describe('a spreadsheet', () => {
  it('keeps each sheet’s columns, suggestion and row counts, and leaves it for a person', async () => {
    const { readFileSync } = jest.requireActual('fs') as typeof import('fs')
    file.base64 = readFileSync('eval/arbor_messy/inputs/19_deliveries.xlsx').toString('base64')
    file.mediaType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    await run('MATERIAL_INTAKE')
    const raw = saved().rawOutput
    expect(saved().status).toBe('COMPLETE')
    expect(raw.sheets[0]).toMatchObject({ name: 'Deliveries Q1', counts: { data: 4, total: 2 } })
    expect(raw.sheets[0].suggestion.columns.map((c: { field: string | null }) => c.field)).toContain(
      'quantity',
    )
    expect(documentUpdate).toHaveBeenLastCalledWith({
      where: { id: 'd' },
      data: { status: 'REVIEW_REQUIRED' },
    })
    expect(create).not.toHaveBeenCalled()
    file.base64 = ''
  })

  // Refocus 4B.5: the same layout again is read with the columns confirmed before.
  it('reads a layout confirmed before with its confirmed columns, asking nothing', async () => {
    const { readFileSync } = jest.requireActual('fs') as typeof import('fs')
    file.base64 = readFileSync('eval/arbor_messy/inputs/19_deliveries.xlsx').toString('base64')
    file.mediaType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    const headers = [
      'Supplier Name',
      'Supplier Code',
      'Goods Description',
      'Goods CN',
      'Weight Amount',
      'Weight Unit',
      'Date received',
    ]
    const fields = [
      'supplier_name',
      'receiving_site',
      'material_type',
      'commodity_code',
      'quantity',
      'unit',
      'delivery_date',
    ]
    remembered.value = {
      columns: headers.map((header, column) => ({ column, header, field: fields[column] })),
    }
    await run('MATERIAL_INTAKE')
    const sheet = saved().rawOutput.sheets[0]
    expect(sheet.remembered).toBe(true)
    expect(sheet.suggestion.columns[1].field).toBe('receiving_site')
    remembered.value = null
    file.base64 = ''
  })

  it('says plainly when a file has no table to read', async () => {
    file.base64 = Buffer.from('just some words\nand more words\n').toString('base64')
    file.mediaType = 'text/csv'
    await run('FUEL_RECEIPT')
    expect(saved()).toMatchObject({
      status: 'FAILED',
      errorMessage: 'No sheet in this file has a table of rows to read.',
    })
    file.base64 = ''
  })
})

// refocus 4E.11: the reading says when a file holds several documents.
it('notes two bills in one file, by page, and says nothing for one', async () => {
  pdf(
    ['Severn Valley Energy', 'Invoice SVE-778120', 'Total consumption: 48,250 kWh'],
    ['Severn Valley Energy', 'Invoice SVE-778121', 'Total consumption: 17,905 kWh'],
  )
  await run('ELECTRICITY_BILL')
  expect(saved().rawOutput.severalDocuments).toEqual({
    count: 2,
    parts: [
      { from: 1, to: 1 },
      { from: 2, to: 2 },
    ],
  })

  jobUpdate.mockReset()
  pdf(['Severn Valley Energy', 'Invoice SVE-778120', 'Total consumption: 48,250 kWh'])
  await run('ELECTRICITY_BILL')
  expect(saved().rawOutput.severalDocuments).toBeUndefined()
})

// refocus 4F.4: where each value was read is kept with the reading.
it('keeps where on the page each value was read', async () => {
  pdf(['Account holder: Acme Ltd', 'Total consumption: 48,250 kWh'])
  await run('ELECTRICITY_BILL')
  expect(saved().rawOutput.places.total_consumption_kwh).toEqual({ kind: 'line', page: 1, line: 2 })
})

// refocus 4G.3: the document's journey, told to the organisation's own webhooks,
// with ids, kinds and counts, never the values read.
it('a document read tells "read" and "needs review", without its values', async () => {
  pdf(['Account holder: Acme Ltd', 'Total consumption: 48,250 kWh'])
  await run('ELECTRICITY_BILL')
  expect(webhooks.map(w => [w.entityId, w.event])).toEqual([
    ['e', 'document.read'],
    ['e', 'document.needs_review'],
  ])
  expect(webhooks[0].data).toMatchObject({ documentId: 'd', documentType: 'ELECTRICITY_BILL' })
  expect(JSON.stringify(webhooks)).not.toContain('48,250')
})

it('a locked file is read as nothing to type from, and says why', async () => {
  items.mockRejectedValue(new UnreadablePdfError(true))
  await run('ELECTRICITY_BILL')
  expect(webhooks.map(w => w.event)).toEqual(['document.read', 'document.needs_review'])
  expect(webhooks[1].data).toMatchObject({ unreadable: 'locked' })
})

it('a reading that gave up after every retry tells "failed"', async () => {
  const config = (
    extractDocumentFunction as unknown as { config: { onFailure: (a: unknown) => Promise<void> } }
  ).config
  const { prisma } = jest.requireMock('@/lib/prisma') as { prisma: Record<string, Record<string, unknown>> }
  prisma.extractionJob.updateMany = async () => ({})
  prisma.document.updateMany = async () => ({})
  await config.onFailure({
    event: { data: { event: { data: { documentId: 'd', entityId: 'e', documentType: 'GAS_BILL' } } } },
    error: new Error('boom'),
  })
  expect(webhooks).toEqual([
    {
      entityId: 'e',
      event: 'document.failed',
      data: { documentId: 'd', documentType: 'GAS_BILL', reason: 'gave_up' },
    },
  ])
})
