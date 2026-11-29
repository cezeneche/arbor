// The unit a figure is saved in. Pure.
//
// A document often states the unit in its own field, or in the field's name, and
// the figure arrives with none. Saved as "unknown" it could never be converted
// or added to another.

const UNIT_FIELDS: Record<string, readonly string[]> = {
  shipment_weight: ['weight_unit'],
  declared_weight: ['weight_unit'],
  gross_weight: ['gross_weight_unit', 'weight_unit'],
  energy_consumption: ['energy_unit'],
  energy_consumption_total: ['energy_unit'],
  calorific_value: ['calorific_value_unit'],
  yield_quantity: ['yield_unit'],
  factor_value: ['factor_unit'],
  total_co2e: ['total_co2e_unit'],
  total_value: ['currency'],
}

const NAMED_IN: Record<string, string> = {
  total_consumption_kwh: 'kwh',
  total_consumption_m3: 'm3',
  quantity_mwh: 'mwh',
  quantity_m3: 'm3',
  quantity_tonnes: 'tonnes',
  area_hectares: 'hectares',
  embedded_emissions_tco2e: 'tco2e',
  embedded_emissions_per_tonne: 'tco2e/t',
  nitrogen_content_percent: 'percent',
  average_herd_size: 'count',
}

export function recordUnit(
  fieldName: string,
  rawUnit: string | null | undefined,
  values: Readonly<Record<string, string | null | undefined>>,
): string | null {
  const beside = rawUnit?.trim()
  if (beside) return beside
  for (const field of UNIT_FIELDS[fieldName] ?? ['unit']) {
    const stated = values[field]?.trim()
    if (stated) return stated
  }
  return NAMED_IN[fieldName] ?? null
}
