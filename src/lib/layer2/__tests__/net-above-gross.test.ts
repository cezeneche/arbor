import { netAboveGrossErrors } from '../confirm/check'

// Refocus 4A.4: net mass can never exceed gross mass, so saving one that does
// is refused until a person corrects one of the two.
const values = (entries: Record<string, string>) => new Map(Object.entries(entries))

describe('netAboveGrossErrors', () => {
  it('refuses a goods line whose net mass is above its gross mass', () => {
    expect(
      netAboveGrossErrors(values({ 'lines[0].net_mass_kg': '9400', 'lines[0].gross_mass_kg': '900' })),
    ).toEqual([
      {
        fieldName: 'lines[0].net_mass_kg',
        problem: 'net_above_gross',
        message:
          'The net weight is more than the gross weight, which cannot be. Correct whichever was misread.',
      },
    ])
  })

  it('allows net equal to or below gross, and a line with no gross mass', () => {
    expect(
      netAboveGrossErrors(values({ 'lines[0].net_mass_kg': '900', 'lines[0].gross_mass_kg': '900' })),
    ).toEqual([])
    expect(
      netAboveGrossErrors(values({ 'lines[1].net_mass_kg': '850', 'lines[1].gross_mass_kg': '900' })),
    ).toEqual([])
    expect(netAboveGrossErrors(values({ 'lines[0].net_mass_kg': '9400' }))).toEqual([])
  })
})
