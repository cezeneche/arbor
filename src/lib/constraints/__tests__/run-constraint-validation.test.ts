// Refocus 4F.3: the physical checks run when a document is saved whether or not
// the brain is up. Before, they were a call to the brain and silent when it was
// down: a negative consumption saved with no flag at all.
const created: unknown[] = []
jest.mock('@/lib/prisma', () => ({
  prisma: {
    dataRecord: {
      findMany: async () => [
        {
          id: 'r1',
          fieldName: 'total_consumption_kwh',
          value: -48250,
          entityId: 'e1',
          entity: { sector: 'steel' },
        },
        {
          id: 'r2',
          fieldName: 'embedded_emissions_per_tonne',
          value: 4.2,
          entityId: 'e1',
          entity: { sector: 'steel' },
        },
      ],
    },
    validationFlag: {
      findMany: async () => [],
      createMany: async (a: { data: unknown[] }) => {
        created.push(...a.data)
      },
    },
  },
}))
jest.mock('@/lib/stewardship/route-flags', () => ({
  stampFlagOwnership: async (flags: unknown[]) => flags,
}))
const brain = jest.fn()
global.fetch = brain as unknown as typeof fetch

import { runConstraintValidation } from '../run-constraint-validation'

it('flags a negative consumption and an implausible intensity with the brain switched off', async () => {
  delete process.env.BRAIN_URL
  delete process.env.BRAIN_INTERNAL_TOKEN
  const flags = await runConstraintValidation('doc-1')
  expect(flags.map(f => [f.dataRecordId, f.severity, f.message])).toEqual([
    ['r1', 'CRITICAL', 'total_consumption_kwh cannot be negative'],
    ['r2', 'CRITICAL', 'emissions intensity 4.2 is outside the plausible steel range [0.5, 3.5]'],
  ])
  expect(created).toHaveLength(2)
  expect(brain).not.toHaveBeenCalled()
})
