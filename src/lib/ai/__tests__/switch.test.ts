import { aiEnabled, AiSwitchedOffError } from '../switch'
import { anthropicClient } from '../anthropic-client'
import { composeAnswer } from '@/lib/query-interpreter/answer'
import { parseDataRequestEmail } from '@/lib/requests/parse-request'
import { missingProductionEnv, REQUIRED_PRODUCTION_ENV } from '@/lib/production-env'

const ORIGINAL = { ...process.env }
const realFetch = global.fetch
const fetchSpy = jest.fn()
beforeEach(() => {
  process.env = { ...ORIGINAL, ANTHROPIC_API_KEY: 'sk-ant-still-set' }
  delete process.env.AI_CALLS
  delete process.env.OCR_ADAPTER
  fetchSpy.mockReset()
  global.fetch = fetchSpy as unknown as typeof fetch
})
afterAll(() => {
  process.env = ORIGINAL
  global.fetch = realFetch
})

describe('with the switch off', () => {
  it('is off when unset, and for anything but "on", whatever key is present', () => {
    for (const v of [undefined, '', 'off', 'true', '1', 'ON ']) expect(aiEnabled({ AI_CALLS: v })).toBe(false)
    expect(aiEnabled({ AI_CALLS: 'on' })).toBe(true)
  })

  it('refuses to make a client at all', () => {
    for (const kind of ['interactive', 'background', 'extraction'] as const)
      expect(() => anthropicClient(kind)).toThrow(AiSwitchedOffError)
  })

  it('answers and parses without calling anything', async () => {
    const answer = await composeAnswer({
      question: 'q',
      interpretation: 'energy records',
      records: [],
      plainEnglish: true,
    })
    expect(answer).toMatch(/No stored records match/)
    expect(await parseDataRequestEmail('please send 2026 electricity')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('does not need the key to build or to be ready', () => {
    const env = Object.fromEntries(REQUIRED_PRODUCTION_ENV.map(k => [k, 'x']))
    const missing = missingProductionEnv(env)
    expect(missing).not.toContain('ANTHROPIC_API_KEY')
    expect(missingProductionEnv({ ...env, AI_CALLS: 'on' })).toContain('ANTHROPIC_API_KEY')
  })
})
