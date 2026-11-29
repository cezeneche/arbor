import { recordUnit } from '../record-unit'

describe('recordUnit', () => {
  it('uses the unit beside the figure', () => {
    expect(recordUnit('quantity', 'kg', { unit: 'tonnes' })).toBe('kg')
  })
  it('uses the document’s own unit field when the figure has none', () => {
    expect(recordUnit('quantity', null, { unit: 'litres' })).toBe('litres')
    expect(recordUnit('shipment_weight', null, { weight_unit: 'lbs' })).toBe('lbs')
    expect(recordUnit('energy_consumption_total', '', { energy_unit: 'kWh' })).toBe('kWh')
  })
  it('uses the unit a field is named in', () => {
    expect(recordUnit('total_consumption_kwh', null, {})).toBe('kwh')
    expect(recordUnit('quantity_mwh', null, {})).toBe('mwh')
    expect(recordUnit('area_hectares', null, {})).toBe('hectares')
  })
  it('has no answer otherwise', () => {
    expect(recordUnit('quantity', null, {})).toBeNull()
  })
})
