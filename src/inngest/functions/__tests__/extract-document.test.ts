// Reading a document drafts values; it never saves one. And a reading service
// that does not answer is not a bad document.
jest.mock('@/inngest/client', () => ({
  inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) },
}))
jest.mock('@/lib/notifications', () => ({ sendNotification: jest.fn() }))
jest.mock('@/lib/storage-retrieval', () => ({
  fetchDocumentAsBase64: async () => ({ base64: '', mediaType: 'application/pdf' }),
}))
const extract = jest.fn()
jest.mock('@/lib/extraction/engine', () => ({
  detectLanguage: async () => ({ language: 'en' }),
  assessImageQuality: async () => ({ quality: 5, issues: [] }),
  extractDocumentWithConsistency: (...a: unknown[]) => extract(...a),
}))
const create = jest.fn()
const documentUpdate = jest.fn()
const jobUpdate = jest.fn()
jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: {
      findUniqueOrThrow: async () => ({ blobUrl: 'x' }),
      update: (a: unknown) => documentUpdate(a),
      updateMany: (a: unknown) => documentUpdate(a),
    },
    extractionJob: {
      create: async () => ({ id: 'job1' }),
      update: (a: unknown) => jobUpdate(a),
      updateMany: (a: unknown) => jobUpdate(a),
    },
    dataRecord: { create: (a: unknown) => create(a), findMany: async () => [] },
  },
}))

import { extractDocumentFunction } from '../extract-document'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'

// The reading path that uses the model. Reading without it has its own test.
beforeEach(() => void (process.env.AI_CALLS = 'on'))
afterAll(() => void delete process.env.AI_CALLS)

const fn = extractDocumentFunction as unknown as {
  config: { onFailure: (a: unknown) => Promise<void> }
  handler: (a: unknown) => Promise<{ success: boolean }>
}
const run = () =>
  fn.handler({
    event: {
      data: { documentId: 'd', entityId: 'e', entityName: 'Acme Ltd', documentType: 'ELECTRICITY_BILL' },
    },
    step: { run: async (_: string, f: () => unknown) => f() },
  })
const fields = (over: Record<string, string> = {}) =>
  DOCUMENT_FIELD_DEFINITIONS.ELECTRICITY_BILL.map(d => ({
    fieldName: d.name,
    rawValue:
      over[d.name] ??
      (d.name === 'read_type' ? 'ACTUAL' : d.name === 'account_holder_name' ? 'Acme Ltd' : '48,250'),
    rawUnit: 'kWh',
    sourceText: 'x',
    confidenceScore: 0.99,
    flagged: false,
    flagReason: null,
  }))
const statuses = () => documentUpdate.mock.calls.map(c => c[0].data.status)

beforeEach(() => [extract, create, documentUpdate, jobUpdate].forEach(m => m.mockReset()))

it('saves nothing, however clean the document, and leaves it for a person', async () => {
  extract.mockResolvedValue({
    success: true,
    fields: fields(),
    documentTypeConfirmed: '',
    extractionNotes: '',
    rawResponse: '',
    languageNote: null,
  })
  await run()
  expect(create).not.toHaveBeenCalled()
  expect(statuses().at(-1)).toBe('REVIEW_REQUIRED')
})

it('flags a figure whose decimal point is in doubt before anyone sees it', async () => {
  extract.mockResolvedValue({
    success: true,
    fields: fields({ total_consumption_kwh: '24.500' }),
    documentTypeConfirmed: '',
    extractionNotes: '',
    rawResponse: '',
    languageNote: null,
  })
  await run()
  const stored = jobUpdate.mock.calls.at(-1)![0].data.extractedFields.create as {
    fieldName: string
    flagged: boolean
  }[]
  expect(stored.find(f => f.fieldName === 'total_consumption_kwh')!.flagged).toBe(true)
})

it('does not reject a document because the reading service failed', async () => {
  extract.mockRejectedValue(new Error('400 Your credit balance is too low'))
  await expect(run()).rejects.toThrow()
  expect(statuses()).not.toContain('REJECTED')
})

it('tells the person their document is not at fault, without the service’s own words', async () => {
  await fn.config.onFailure({
    event: { data: { event: { data: { documentId: 'd' } } } },
    error: new Error('400 Your credit balance is too low'),
  })
  const message = jobUpdate.mock.calls[0][0].data.errorMessage as string
  expect(message).toMatch(/Nothing is wrong with the file/)
  expect(message).not.toMatch(/credit/)
})
