import { canonicaliseMeasurement, resolveUnit } from '../canonical-measurement'

// Spellings from the messy-data set. A unit that was not recognised refused the
// whole document, so a renewable certificate in MWh could not be saved at all.
describe('unit spellings on real documents', () => {
  it.each([
    ['MWh', 1, 3600, 'mj'],
    ['GWh', 1, 3_600_000, 'mj'],
    ['KGM', 5, 5, 'kg'],
    ['TNE', 2, 2000, 'kg'],
    ['metric tons', 1, 1000, 'kg'],
    ['metric tonnes', 1, 1000, 'kg'],
    ['pounds', 10, 4.53592, 'kg'],
    ['Ltrs', 1000, 1, 'm3'],
    ['ltr.', 1000, 1, 'm3'],
    ['cbm', 3, 3, 'm3'],
    ['cubic metres', 3, 3, 'm3'],
    ['ha', 1, 10000, 'm2'],
    ['MTK', 4, 4, 'm2'],
    ['kg CO2e', 1, 1, 'kg_co2e'],
    ['t CO₂e', 1, 1000, 'kg_co2e'],
    ['kilograms', 1, 1, 'kg'],
  ])('%s', (unit, value, si, siUnit) => {
    const out = canonicaliseMeasurement(value, unit)
    expect(out.value).toBeCloseTo(si, 6)
    expect(out.unit).toBe(siUnit)
  })

  it.each([['pcs'], ['EA'], ['bundles'], ['coils'], ['pallets'], ['no.']])('%s is a count', unit => {
    expect(canonicaliseMeasurement(7, unit)).toEqual({ value: 7, unit: 'count' })
  })

  it.each([
    ['£', 'gbp'],
    ['GBP', 'gbp'],
    ['EUR', 'eur'],
    ['MJ/m3', 'mj/m3'],
    ['tCO2e/t', 'tco2e/t'],
  ])('%s is kept as it is', (unit, kept) => {
    expect(canonicaliseMeasurement(39.4, unit)).toEqual({ value: 39.4, unit: kept })
  })

  // A UK "ton" is three different masses, and a gallon is two volumes.
  it.each([['ton'], ['tons'], ['gallons'], ['tCO2'], ['']])('%s is asked about, not guessed', unit => {
    expect(resolveUnit(unit)).toBeNull()
  })
})
