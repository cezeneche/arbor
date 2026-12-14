// Refocus 4F.3: the physical checks in TypeScript give the brain's answers on
// the same inputs, so saving no longer needs the brain. The fixture holds the
// brain's own answers (scripts/constraints/brain-parity.py writes it).
import parity from './fixtures/brain-parity.json'
import { checkRecord, checkPhysical, formatG } from '../physical-checks'

type Case = { fields: Record<string, number | null>; sector: string | null; violations: unknown[] }

describe('the same answers as the brain', () => {
  it.each((parity as unknown as Case[]).map((c, i) => [i, c] as const))('case %i', (_i, c) => {
    expect(checkRecord(c.fields, c.sector)).toEqual(c.violations)
  })
})

it('numbers are written as Python writes them with :g', () => {
  expect(
    [200, 2.5, 0.1, 1234567, 1851850.5, 2e-5, 0.0001, 1e21, -2.5, 0, 100000, 1000000].map(formatG),
  ).toEqual([
    '200',
    '2.5',
    '0.1',
    '1.23457e+06',
    '1.85185e+06',
    '2e-05',
    '0.0001',
    '1e+21',
    '-2.5',
    '0',
    '100000',
    '1e+06',
  ])
})

it('checks a batch by document, and never completes a missing value', () => {
  const out = checkPhysical([
    { id: 'doc-1', sector: 'steel', fields: { quantity_tonnes: 12, embedded_emissions_per_tonne: 2 } },
    { id: 'doc-2', fields: { total_consumption_kwh: -1 } },
  ])
  expect(out).toEqual([
    { id: 'doc-1', violations: [], completions: [] },
    {
      id: 'doc-2',
      violations: [
        {
          field: 'total_consumption_kwh',
          type: 'NON_NEGATIVITY',
          severity: 'CRITICAL',
          message: 'total_consumption_kwh cannot be negative',
        },
      ],
      completions: [],
    },
  ])
})

it('a sector named like a built-in name is no sector', () => {
  expect(checkRecord({ embedded_emissions_per_tonne: 99 }, 'constructor')).toEqual([])
})
