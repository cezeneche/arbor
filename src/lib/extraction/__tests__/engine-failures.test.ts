// What happens when the model does not give a whole answer.
const create = jest.fn()
jest.mock('@/lib/ai/anthropic-client', () => ({
  anthropicClient: () => ({ messages: { create: (a: unknown) => create(a) } }),
}))
jest.mock('@/lib/brain/fusion-client', () => ({ fuseFields: jest.fn() }))

import { extractDocument, extractDocumentWithConsistency } from '../engine'
import { extractDocumentText } from '../document-text'

const input = {
  documentBase64: '',
  mediaType: 'application/pdf' as const,
  documentType: 'ELECTRICITY_BILL',
  entityName: 'A',
}
const reply = (text: string, stop_reason = 'end_turn') => ({ content: [{ type: 'text', text }], stop_reason })
beforeEach(() => create.mockReset())

it('throws when no sample was answered, so the step is retried', async () => {
  create.mockRejectedValue(new Error('429'))
  await expect(extractDocumentWithConsistency(input, { samples: 3 })).rejects.toThrow('429')
})

it('reports the document when the model answered and the answer was unusable', async () => {
  create.mockResolvedValue(reply('I cannot read this'))
  expect((await extractDocumentWithConsistency(input, { samples: 3 })).success).toBe(false)
})

it.each([['ELECTRICITY_BILL'], ['OTHER']])(
  'treats a cut-off answer as no answer (%s)',
  async documentType => {
    create.mockResolvedValue(reply('{"fields":[{"fieldName":"quantity","rawValue":"1"}]}', 'max_tokens'))
    const out = await extractDocument({ ...input, documentType })
    expect(out.success).toBe(false)
    expect(out.extractionNotes).toMatch(/cut off/)
  },
)

it('records that a transcription stopped before the end', async () => {
  create.mockResolvedValue(reply('page one', 'max_tokens'))
  const out = await extractDocumentText('', 'application/pdf', { adapter: 'transcribe' })
  expect(out.truncated).toBe(true)
  expect(out.truncationReason).toMatch(/too long/)
})
