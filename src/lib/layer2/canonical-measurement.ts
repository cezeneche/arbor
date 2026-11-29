// Layer 2 — the unit a record is stored in. Pure.
//
// Every record is stored in its dimension's SI unit, whichever path wrote it.
// The conversion API converts from SI on output and every aggregate adds stored
// values together, so a record stored as "100 kwh" beside one stored as
// "360 mj" is two figures that silently cannot be summed. The original value
// and unit are kept on the record beside the canonical ones.
import { isSupportedUnit, normaliseToSI, type SupportedUnit } from '@/lib/layer3/unit-conversion'

// Spellings that turn up on real documents and in API payloads. A "ton" and a
// "gallon" are left out on purpose: each is more than one size, and a person has
// to say which.
const SPELLINGS: Partial<Record<SupportedUnit, string>> = {
  mwh: 'megawatt hours|megawatt-hours',
  kwh: 'kw h|kilowatt hours|kilowatt-hours|kwhr',
  tonnes: 't|tonne|mt|tne|metric ton|metric tons|metric tonne|metric tonnes',
  kg: 'kgs|kgm|kilo|kilos|kilogram|kilograms|kilogramme|kilogrammes',
  g: 'gram|grams|grm',
  lbs: 'lb|pound|pounds|lbr',
  m3: 'cu.m|cu m|cbm|mtq|cubic metre|cubic metres|cubic meter|cubic meters',
  litres: 'l|ltr|ltrs|lt|liter|liters|litre',
  ml: 'millilitre|millilitres',
  m2: 'sqm|sq m|mtk|square metre|square metres',
  hectares: 'ha|hectare',
  acres: 'acre|ac',
  km: 'kms|kilometre|kilometres|kmt',
  miles: 'mile|mi',
  tonnes_co2e: 'tco2e|t co2e|tonne co2e|tonnes co2e|tco2eq|t co2eq',
  kg_co2e: 'kgco2e|kg co2e|kgco2eq|kg co2eq',
}
const ALIASES = new Map<string, SupportedUnit>(
  Object.entries(SPELLINGS).flatMap(([unit, names]) =>
    names.split('|').map(name => [name, unit as SupportedUnit] as const),
  ),
)

// Figures with no physical dimension, or a rate. Stored as given; nothing
// converts them.
const KEPT: Record<string, string> = {
  unknown: 'unknown',
  count:
    'count|unit|units|pc|pcs|piece|pieces|ea|each|no|nos|bundle|bundles|coil|coils|pallet|pallets|box|boxes|bag|bags|sheet|sheets|roll|rolls|bar|bars|set|sets|head',
  percent: 'percent|%|pct',
  gbp: 'gbp|£',
  eur: 'eur|€',
  usd: 'usd|$',
  'mj/m3': 'mj/m3',
  'mj/kg': 'mj/kg',
  'tco2e/t': 'tco2e/t|t co2e/t|tco2e per tonne|tco2e/tonne',
  'kgco2e/kwh': 'kgco2e/kwh|kg co2e/kwh|kg co2e per kwh|kgco2e per kwh',
}
const UNITLESS = new Map(
  Object.entries(KEPT).flatMap(([kept, names]) => names.split('|').map(name => [name, kept] as const)),
)

export type ResolvedUnit = { kind: 'measured'; unit: SupportedUnit } | { kind: 'unitless'; unit: string }

export class UnsupportedUnitError extends Error {
  constructor(readonly unit: string) {
    super(
      `Arbor does not recognise the unit "${unit}", so the figure could not be stored in a form every total can use.`,
    )
    this.name = 'UnsupportedUnitError'
  }
}

export function resolveUnit(raw: string): ResolvedUnit | null {
  const key = raw
    .trim()
    .toLowerCase()
    .replace(/₂|²/g, '2')
    .replace(/³/g, '3')
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
  if (!key) return null
  if (isSupportedUnit(key)) return { kind: 'measured', unit: key }
  const alias = ALIASES.get(key)
  if (alias) return { kind: 'measured', unit: alias }
  const unitless = UNITLESS.get(key)
  if (unitless) return { kind: 'unitless', unit: unitless }
  return null
}

/** The value and unit a record is stored under. Throws for a unit it cannot convert. */
export function canonicaliseMeasurement(value: number, unit: string): { value: number; unit: string } {
  const resolved = resolveUnit(unit)
  if (!resolved) throw new UnsupportedUnitError(unit)
  if (resolved.kind === 'unitless') return { value, unit: resolved.unit }
  const { value: si, siUnit } = normaliseToSI(value, resolved.unit)
  return { value: si, unit: siUnit }
}

/** Whether a unit can be stored. For validating input before a write begins. */
export function isStorableUnit(unit: string): boolean {
  return resolveUnit(unit) !== null
}
