// Review policy. Pure: no DB, no AI, no side effects. Nothing is saved as a
// record before a person has checked it (PRD section 13), so this decides what a
// person is asked, what period a record covers, and the weekly digest's counts.

import { isCbamRelevant } from '@/lib/nucleos/cbam-relevance'
import { parseDocumentDate } from '@/lib/normalise/date'

// High-stakes types always route to per-document review and are never silently
// declared — a wrong CBAM/customs/certificate record carries real liability.
export const CRITICAL_DOCUMENT_TYPES = new Set([
  'CBAM_DECLARATION',
  'CUSTOMS_DECLARATION',
  'PRODUCT_CERTIFICATE',
  'ENVIRONMENTAL_CERTIFICATE',
  'RENEWABLE_CERTIFICATE',
  'LAND_USE_CERTIFICATE',
  'CHAIN_OF_CUSTODY',
])

export function isCriticalDocumentType(documentType: string): boolean {
  return CRITICAL_DOCUMENT_TYPES.has(documentType)
}

// Numeric fields that become DataRecords. Single source of truth, shared by
// the review screens and the admissibility rules.
export const NUMERIC_FIELDS = new Set([
  'total_consumption_kwh',
  'total_consumption_m3',
  'calorific_value',
  'quantity',
  'quantity_produced',
  'area_hectares',
  'yield_quantity',
  'quantity_mwh',
  'shipment_weight',
  'declared_weight',
  'gross_weight',
  'embedded_emissions_tco2e',
  'embedded_emissions_per_tonne',
  'quantity_tonnes',
  'total_value',
  'factor_value',
  'total_co2e',
  'quantity_m3',
  'nitrogen_content_percent',
  'energy_consumption',
  'energy_consumption_total',
  'average_herd_size',
])

/** Quantities that cannot be below nothing. An amount of money can: a credit. */
export const NON_NEGATIVE_FIELDS: readonly string[] = [...NUMERIC_FIELDS].filter(f => f !== 'total_value')

/**
 * How many values a document adds to the weekly digest: every figure it would
 * save, since none is saved until it is checked, and anything else it was unsure
 * of. Counting flags alone left out a document with none, which still waits.
 */
export function digestFieldCount(doc: {
  fields: readonly { fieldName: string; rawValue: string | null; flagged: boolean }[]
}): number {
  return doc.fields.filter(
    f => f.flagged || (NUMERIC_FIELDS.has(f.fieldName) && (f.rawValue ?? '').trim() !== ''),
  ).length
}

export interface ReviewQueueSummary {
  fieldCount: number
  estimatedMinutes: number
}

const SECONDS_PER_FIELD = 30

/** "N fields need ~M minutes" — the line the digest and /review header show. */
export function summariseReviewQueue(fieldCount: number): ReviewQueueSummary {
  const estimatedMinutes =
    fieldCount <= 0 ? 0 : Math.max(1, Math.round((fieldCount * SECONDS_PER_FIELD) / 60))
  return { fieldCount: Math.max(0, fieldCount), estimatedMinutes }
}

// PERIOD DERIVATION
// A record's period must be a deterministic function of the DOCUMENT, never of
// when it happened to be uploaded.
//
// It used to fall back to `now - 365 days → now` at millisecond precision. 12 of
// the 20 record-producing document types carry no period_start/period_end, so
// that fallback was the majority case: the same customs declaration uploaded
// twice produced two different periods, supersession (which matches on exact
// entity+domain+fieldName+period) missed, and both records stayed active. A
// silent double count — precisely what the duplication check exists to prevent.
//
// Resolution order:
//   1. explicit period fields
//   2. the document type's own activity date → that whole day
//   3. a year field → that whole calendar year
//   4. otherwise none: the reviewer is asked

/**
 * When the activity happened, per document type — deliberately the activity date
 * rather than the paperwork date. A freight invoice is anchored to the shipment,
 * not to when it was billed; a carbon footprint report to its data year, not its
 * publication date. First match wins.
 */
const PERIOD_ANCHOR_FIELDS: Record<string, string[]> = {
  FUEL_RECEIPT: ['purchase_date'],
  MATERIAL_INTAKE: ['delivery_date'],
  DELIVERY_NOTE: ['delivery_date'],
  // declaration_date is the generic extractor's name; a Nucleos (CBAM)
  // extraction has none and dates the import instead. Without the CBAM names a
  // customs declaration fell through to the review date, and its case to the
  // quarter it happened to be reviewed in.
  CUSTOMS_DECLARATION: ['declaration_date', 'import_date', 'invoice_date'],
  BILL_OF_LADING: ['date_of_issue'],
  SUPPLIER_INVOICE: ['import_date', 'invoice_date'],
  PURCHASE_ORDER: ['po_date'],
  FREIGHT_INVOICE: ['shipment_date', 'invoice_date'],
  CROP_YIELD_RECORD: ['harvest_date'],
  FERTILISER_RECORD: ['application_date'],
  LAND_USE_CERTIFICATE: ['issue_date'],
  PRODUCT_CERTIFICATE: ['issue_date'],
  ENVIRONMENTAL_CERTIFICATE: ['issue_date'],
  BILL_OF_MATERIALS: ['effective_date'],
  // After production_period_*: a Nucleos extraction of a CBAM declaration
  // carries the CBAM vocabulary's dates instead.
  CBAM_DECLARATION: ['import_date', 'invoice_date'],
}

/** Year-valued fields naming the period the document's figures describe. */
const PERIOD_ANCHOR_YEAR_FIELDS: Record<string, string[]> = {
  CARBON_FOOTPRINT_REPORT: ['data_year'],
  EMISSIONS_FACTOR_DOC: ['reporting_year'],
  RENEWABLE_CERTIFICATE: ['vintage_year'],
  ESG_REPORT: ['reporting_year'],
}

const startOfDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0))

const endOfDay = (d: Date) =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999))

/**
 * The period the document itself states or dates, or null when it does
 * neither. There is no fallback: a period nobody stated used to become the last
 * 365 days, and a bill was filed over a year it did not cover. A person is asked.
 */
export function documentPeriod(
  values: Record<string, string | null | undefined>,
  /** documentType selects the anchor date field; without it only a stated period counts. */
  opts: { documentType?: string } = {},
): { periodStart: Date; periodEnd: Date } | null {
  // 1. The document states its own period.
  const statedStart = parseDocumentDate(values['period_start'] ?? values['production_period_start'])
  const statedEnd = parseDocumentDate(values['period_end'] ?? values['production_period_end'])
  // A period that ends before it starts is a misread, not a period.
  if (statedStart && statedEnd && statedEnd >= statedStart)
    return { periodStart: statedStart, periodEnd: statedEnd }

  // 2. A single activity date — the record covers that day.
  const anchorFields = opts.documentType ? (PERIOD_ANCHOR_FIELDS[opts.documentType] ?? []) : []
  for (const field of anchorFields) {
    const anchor = parseDocumentDate(values[field])
    if (anchor) return { periodStart: startOfDay(anchor), periodEnd: endOfDay(anchor) }
  }

  // 3. A year — the record covers that calendar year.
  const yearFields = opts.documentType ? (PERIOD_ANCHOR_YEAR_FIELDS[opts.documentType] ?? []) : []
  for (const field of yearFields) {
    const raw = values[field]?.trim()
    if (!raw) continue
    const year = Number(raw)
    if (!Number.isInteger(year) || year < 1900 || year > 2200) continue
    return {
      periodStart: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
      periodEnd: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
    }
  }

  return null
}

/**
 * Whether a CBAM document still needs its import date before it is confirmed.
 *
 * A CBAM case is filed for the quarter its period ends in, and an undated
 * declaration was once filed, silently, for the quarter someone happened to
 * review it in. The date is asked for at review, where the document is in
 * front of the person, rather than after the records are certified.
 */
export function missingCbamDocumentDate(
  documentType: string,
  values: Record<string, string | null | undefined>,
): boolean {
  return isCbamRelevant(documentType) && documentPeriod(values, { documentType }) === null
}
