// The physical checks, in TypeScript (refocus 4F.3). Pure: no network, no DB.
//
// A faithful port of check_record in brain/app/constraints.py, giving the same
// answers on the same inputs (the parity fixture in __tests__ holds the brain's
// own answers), so saving no longer needs the brain:
// - quantities that cannot be negative;
// - percentages within 0–100;
// - emissions that must balance: total = tonnes × intensity, within 5%;
// - an emissions intensity plausible for the sector.
// The brain's "complete what is missing" is deliberately not ported: a value a
// source does not hold is marked unreadable, never filled in.
import type { ConstraintRecordInput, ConstraintRecordResult, ConstraintViolation } from '@/lib/brain/types'

export const SECTOR_INTENSITY_RANGE: Record<string, readonly [number, number]> = {
  steel: [0.5, 3.5],
  aluminium: [1.5, 25.0],
  cement: [0.4, 1.2],
  fertiliser: [0.5, 8.0],
  hydrogen: [0.0, 12.0],
}

const NON_NEGATIVE = [
  'quantity_tonnes',
  'embedded_emissions_tco2e',
  'embedded_emissions_per_tonne',
  'total_consumption_kwh',
  'shipment_weight',
  'declared_weight',
  'quantity',
  'quantity_produced',
]
const PERCENT = ['nitrogen_content_percent', 'phosphorus_content_percent', 'potassium_content_percent']
const BALANCE_TOL = 0.05

/** A number as Python's f"{x:g}" writes it: six significant figures, no trailing zeros. */
export function formatG(x: number): string {
  if (x === 0) return Object.is(x, -0) ? '-0' : '0'
  if (!Number.isFinite(x)) return Number.isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf'
  const [mantissa, exp] = x.toExponential(5).split('e')
  const e = Number(exp)
  if (e < -4 || e >= 6) {
    const m = mantissa.includes('.') ? mantissa.replace(/0+$/, '').replace(/\.$/, '') : mantissa
    return `${m}e${e < 0 ? '-' : '+'}${String(Math.abs(e)).padStart(2, '0')}`
  }
  const fixed = x.toFixed(Math.max(0, 5 - e))
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed
}

const num = (fields: Record<string, number | null | undefined>, key: string) => {
  const v = fields[key]
  return typeof v === 'number' ? v : null
}

export function checkRecord(
  fields: Record<string, number | null | undefined>,
  sector?: string | null,
): ConstraintViolation[] {
  const out: ConstraintViolation[] = []
  for (const k of NON_NEGATIVE) {
    const v = num(fields, k)
    if (v !== null && v < 0) {
      out.push({ field: k, type: 'NON_NEGATIVITY', severity: 'CRITICAL', message: `${k} cannot be negative` })
    }
  }
  for (const k of PERCENT) {
    const v = num(fields, k)
    if (v !== null && (v < 0 || v > 100)) {
      out.push({
        field: k,
        type: 'PERCENT_BOUND',
        severity: 'CRITICAL',
        message: `${k} must be within 0–100`,
      })
    }
  }

  const t = num(fields, 'quantity_tonnes')
  const e = num(fields, 'embedded_emissions_tco2e')
  const i = num(fields, 'embedded_emissions_per_tonne')
  if (t !== null && e !== null && i !== null && t > 0 && i >= 0) {
    const expected = t * i
    if (expected > 0 && Math.abs(e - expected) / expected > BALANCE_TOL) {
      out.push({
        field: 'embedded_emissions_tco2e',
        type: 'MASS_BALANCE',
        severity: 'WARNING',
        message: `embedded_emissions_tco2e (${formatG(e)}) does not match quantity_tonnes × per_tonne (${formatG(expected)})`,
      })
    }
  }

  const range =
    sector && Object.hasOwn(SECTOR_INTENSITY_RANGE, sector) ? SECTOR_INTENSITY_RANGE[sector] : undefined
  if (i !== null && range) {
    const [lo, hi] = range
    if (i < lo || i > hi) {
      out.push({
        field: 'embedded_emissions_per_tonne',
        type: 'IMPLAUSIBLE_INTENSITY',
        severity: 'CRITICAL',
        message: `emissions intensity ${formatG(i)} is outside the plausible ${sector} range [${formatG(lo)}, ${formatG(hi)}]`,
      })
    }
  }
  return out
}

/** The brain's /constraints/check answer, computed here; completions are never made. */
export function checkPhysical(records: readonly ConstraintRecordInput[]): ConstraintRecordResult[] {
  return records.map(r => ({ id: r.id, violations: checkRecord(r.fields, r.sector), completions: [] }))
}
