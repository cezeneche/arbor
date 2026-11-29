import { toExtractedFieldRows } from '../field-mapper'
import { explainFlagReason } from '../flag-vocabulary'
import type { CbamExtractionResult } from '../contract'

const line = (line_index: number, over: object = {}) => ({
  line_index,
  cn_code: '73063077',
  net_mass_kg: 24500,
  flags: [],
  evidence: [],
  ...over,
})
const result = (over: object) =>
  ({ fields: [], lines: [], flags: [], ...over }) as unknown as CbamExtractionResult
const rows = (over: object) => new Map(toExtractedFieldRows(result(over)).map(r => [r.fieldName, r]))

it('puts an undecided weight’s warning on that weight, in plain English', () => {
  const r = rows({
    lines: [line(0), line(1)],
    flags: ['ambiguous_quantity:lines[1].net_mass_kg:could be 24,500 or 24.5'],
  })
  expect(r.get('lines[1].net_mass_kg')!.flagReason).toContain('ambiguous_quantity')
  expect(r.get('lines[0].net_mass_kg')!.flagReason ?? '').not.toContain('ambiguous_quantity')
  const [shown] = explainFlagReason('ambiguous_quantity:lines[1].net_mass_kg:could be 24,500 or 24.5')
  expect(shown.explanation).toMatch(/24,500 or 24\.5 kg/)
})

it('says a warning about the whole document once', () => {
  const all = toExtractedFieldRows(
    result({
      lines: [line(0), line(1)],
      flags: ['line_count_disagreement', 'claude_line_mass_not_evidenced:goods line 2:5.0'],
    }),
  )
  expect(all.filter(r => r.flagReason?.includes('line_count_disagreement'))).toHaveLength(1)
  expect(all.filter(r => r.flagReason?.includes('mass_not_evidenced'))).toHaveLength(1)
})

it('says a part that was not read on every value, since it bears on all of them', () => {
  const all = toExtractedFieldRows(result({ lines: [line(0)], flags: ['source_truncated:page cap'] }))
  expect(all.every(r => r.flagReason?.includes('source_truncated'))).toBe(true)
})

it('is not certain of a value nothing on the page was cited for', () => {
  expect(rows({ lines: [line(0)] }).get('lines[0].net_mass_kg')!.confidenceScore).toBeLessThan(0.85)
})

it('offers an empty weight to be filled in, in kilograms', () => {
  const r = rows({
    lines: [line(0, { net_mass_kg: null })],
    flags: ['repair_failed:lines[0].net_mass_kg', 'repair_failed:lines[0].quantity'],
  })
  expect(r.get('lines[0].net_mass_kg')).toMatchObject({ rawValue: null, rawUnit: 'kg' })
  expect(r.has('lines[0].quantity')).toBe(false)
})
