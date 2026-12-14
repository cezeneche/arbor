// Refocus 4B.5–4B.7: previewing and saving a sheet. The rows themselves are
// tested in src/lib/sheets; the batches against a real database.

import { readFileSync } from 'fs'
import { NextRequest } from 'next/server'

type Row = Record<string, unknown>
const xlsx = readFileSync('eval/arbor_messy/inputs/19_deliveries.xlsx')
const state = {
  document: null as Row | null,
  job: { id: 'job-1', rawOutput: {} as Row } as Row | null,
  events: 0,
}
const calls = { sent: [] as Row[], jobUpdates: [] as Row[], mappings: [] as Row[], retired: [] as Row[] }

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
  requireAuth: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/storage-retrieval', () => ({
  fetchDocumentAsBase64: async () => ({ base64: xlsx.toString('base64'), mediaType: 'x' }),
}))
jest.mock('@/inngest/client', () => ({ inngest: { send: async (e: Row) => calls.sent.push(e) } }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: { findUnique: async () => state.document },
    extractionJob: {
      findFirst: async () => state.job,
      update: async (a: Row) => calls.jobUpdates.push(a),
    },
    event: { count: async () => state.events },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        extractionJob: { update: async (a: Row) => calls.jobUpdates.push(a) },
        layoutMapping: {
          updateMany: async (a: Row) => calls.retired.push(a),
          create: async (a: Row) => calls.mappings.push(a),
        },
      }),
  },
}))

import { POST as preview } from '../preview/route'
import { POST as save, GET as progress } from '../save/route'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const doc = (o: Row = {}): Row => ({
  id: 'doc-1',
  entityId: 'entity-1',
  documentType: 'MATERIAL_INTAKE',
  status: 'REVIEW_REQUIRED',
  blobUrl: 'b',
  fileType: XLSX_MIME,
  ...o,
})
const mapping = [
  'supplier_name',
  null,
  'material_type',
  'commodity_code',
  'quantity',
  'unit',
  'delivery_date',
].map((field, column) => ({ column, field }))
const body = { sheet: 'Deliveries Q1', mapping }

async function call(
  fn: (r: NextRequest, c: { params: Promise<{ id: string }> }) => Promise<Response>,
  b?: unknown,
) {
  const res = await fn(
    new NextRequest(
      'http://arbor.test/x',
      b === undefined ? {} : { method: 'POST', body: JSON.stringify(b) },
    ),
    { params: Promise.resolve({ id: 'doc-1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = doc()
  state.job = { id: 'job-1', rawOutput: { sheets: [] } }
  state.events = 0
  calls.sent = []
  calls.jobUpdates = []
  calls.mappings = []
  calls.retired = []
})

describe('preview', () => {
  it('shows the rows that will be saved, each value with its cell, and what will not be saved', async () => {
    const { status, body: b } = await call(preview, body)
    expect(status).toBe(200)
    expect(b.toSave).toBe(4)
    expect(b.sample[0]).toMatchObject({ row: 5 })
    expect(b.sample[0].values).toContainEqual({
      label: 'Supplier',
      text: 'Borusan Mannesmann',
      ref: 'Deliveries Q1!A5',
    })
    expect(b.skipped.map((s: Row) => s.row)).toEqual([8, 12])
  })

  it('refuses a field this kind of document does not hold, or one field on two columns', async () => {
    const wrong = await call(preview, { ...body, mapping: [{ column: 0, field: 'certificate_number' }] })
    expect(wrong.body.code).toBe('MAPPING_ERROR')
    const twice = await call(preview, {
      ...body,
      mapping: [
        { column: 0, field: 'quantity' },
        { column: 4, field: 'quantity' },
      ],
    })
    expect(twice.body.error).toBe('Two columns are set to the same thing. Choose one.')
  })

  it('refuses a document that is not a spreadsheet, or is someone else’s', async () => {
    state.document = doc({ fileType: 'application/pdf' })
    expect((await call(preview, body)).body.code).toBe('NOT_A_SHEET')
    state.document = doc({ entityId: 'entity-2' })
    expect((await call(preview, body)).status).toBe(403)
  })
})

describe('save', () => {
  it('starts the save in the background, remembering the columns it was started with', async () => {
    const { status } = await call(save, body)
    expect(status).toBe(202)
    expect(calls.sent[0]).toMatchObject({
      name: 'sheet/save.requested',
      data: { documentId: 'doc-1', sheet: 'Deliveries Q1' },
    })
    expect((calls.jobUpdates[0] as { data: { rawOutput: Row } }).data.rawOutput.saving).toMatchObject({
      sheet: 'Deliveries Q1',
    })
  })

  it('resumes a save that stopped, with the same columns, remembering nothing new', async () => {
    state.job = { id: 'job-1', rawOutput: { saving: { ...body, keepRepeats: [] } } }
    expect((await call(save, body)).status).toBe(202)
    expect(calls.mappings).toEqual([])
  })

  // Refocus 4B.5.
  it('remembers the confirmed columns for this layout, replacing the ones before', async () => {
    const sheet = {
      name: 'Deliveries Q1',
      layoutKey: 'k1',
      columns: mapping.map(m => ({ index: m.column, header: `H${m.column}` })),
    }
    state.job = { id: 'job-1', rawOutput: { sheets: [sheet] } }
    await call(save, body)
    const where = {
      ownerEntityId: 'entity-1',
      documentType: 'MATERIAL_INTAKE',
      layoutKey: 'k1',
      isActive: true,
    }
    expect(calls.retired).toEqual([{ where, data: { isActive: false } }])
    expect((calls.mappings[0] as { data: Row }).data).toMatchObject({ ...where, confirmedById: 'user-1' })
    expect((calls.mappings[0] as { data: { columns: Row[] } }).data.columns[4]).toEqual({
      column: 4,
      header: 'H4',
      field: 'quantity',
    })
  })

  it('refuses other columns while a save is under way', async () => {
    state.job = { id: 'job-1', rawOutput: { saving: { ...body, keepRepeats: [] } } }
    const other = { ...body, mapping: mapping.map(m => (m.column === 2 ? { ...m, field: null } : m)) }
    expect((await call(save, other)).body.code).toBe('ALREADY_SAVING')
    expect(calls.sent).toEqual([])
  })

  it('refuses a sheet already saved', async () => {
    state.document = doc({ status: 'ACCEPTED' })
    expect((await call(save, body)).body.code).toBe('ALREADY_CONFIRMED')
  })

  it('reports how many rows are saved, and when the last batch is in', async () => {
    state.events = 1200
    expect((await call(progress)).body).toEqual({ saved: 1200, done: false })
    state.document = doc({ status: 'ACCEPTED' })
    expect((await call(progress)).body).toEqual({ saved: 1200, done: true })
  })
})
