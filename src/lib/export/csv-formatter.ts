// Layer 3  -  packaging only. No calculation logic.
// Formats DataRecord rows as RFC 4180 CSV.
// Trust tier is always present  -  cannot be omitted.
//
// The agreed definition travels on the same terms. A recipient system given
// "480000 mj" and no statement of what was counted is back to the unverifiable
// spreadsheet the platform exists to replace, so the wording, the boundary and
// the agreement state are columns, not an optional annex. An ungoverned field
// exports empty definition cells and an explicit NONE  -  honest absence, never
// a fabricated meaning.

import type { AttachedDefinition, AttachedAgreement } from '@/lib/layer3/attach-definitions'
import { tierLabel, type Tier } from '@/lib/tier-label'

/** The trust label in plain words: Verified, Declared or Estimated. */
export function trustLabelOf(trustTier: string): string {
  return trustTier === 'A' || trustTier === 'B' || trustTier === 'C'
    ? tierLabel(trustTier as Tier, { plain: true })
    : ''
}

export interface ExportRecord {
  id: string
  domain: string
  fieldName: string
  value: number
  unit: string
  trustTier: string
  confidenceScore: number
  periodStart: Date | string
  periodEnd: Date | string
  extractionMethod: string
  documentId: string | null
  /** Attached by Layer 3 (attachDefinitions). Null when the field is ungoverned. */
  definition?: AttachedDefinition | null
  /** Absent when the caller has not resolved agreement; exported as NONE. */
  agreement?: AttachedAgreement
  /** PRD §20.2 provenance. Optional so a caller that has not loaded them still exports. */
  sourceText?: string | null
  submittedAt?: Date | string | null
  /** The record's audit-chain hash: the reference a verifier checks the chain against. */
  auditHash?: string | null
  originalValue?: number | null
  originalUnit?: string | null
  /** The line or document event the record belongs to (refocus 4G.1); not a CSV column. */
  eventId?: string | null
}

const HEADERS = [
  'id',
  'domain',
  'fieldName',
  'value',
  'unit',
  'trustTier',
  'confidenceScore',
  'periodStart',
  'periodEnd',
  'extractionMethod',
  'sourceDocumentId',
  'definitionVersion',
  'definitionLabel',
  'definitionText',
  'definitionBoundary',
  'definitionSource',
  'definitionAgreement',
  'definitionAgreedVersion',
  // Added at the end (refocus 4A.1) so files importing the columns above by
  // position keep working.
  'sourceText',
  'submittedAt',
  'auditReference',
  'originalValue',
  'originalUnit',
  // Refocus 4A.2: the trust label in plain words, for whoever opens the file.
  'trustLabel',
] as const

// A spreadsheet treats a cell beginning with one of these as a formula, so text
// from a document could run in whoever opens the file. Text cells get a leading
// apostrophe, which spreadsheets show as plain text; numbers are left alone, so
// a negative quantity stays a number.
const FORMULA_START = /^[=+\-@\t\r]/

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let str = String(value)
  if (typeof value === 'string' && FORMULA_START.test(str)) str = `'${str}`
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function toIso(d: Date | string): string {
  if (d instanceof Date) return d.toISOString()
  return d
}

export function formatRecordsAsCSV(records: ExportRecord[]): string {
  const header = HEADERS.join(',')
  const rows = records.map(r => {
    const def = r.definition ?? null
    // An undecorated or ungoverned record still fills every column, so the row
    // width matches the header and the file stays parseable.
    return [
      r.id,
      r.domain,
      r.fieldName,
      r.value,
      r.unit,
      r.trustTier,
      r.confidenceScore,
      toIso(r.periodStart),
      toIso(r.periodEnd),
      r.extractionMethod,
      r.documentId ?? '',
      def?.version ?? '',
      def?.label ?? '',
      def?.definition ?? '',
      def?.boundary ?? '',
      def?.sourceStandard ?? '',
      r.agreement?.status ?? 'NONE',
      r.agreement?.agreedVersion ?? '',
      r.sourceText ?? '',
      r.submittedAt ? toIso(r.submittedAt) : '',
      r.auditHash ?? '',
      r.originalValue ?? '',
      r.originalUnit ?? '',
      trustLabelOf(r.trustTier),
    ]
      .map(escapeCsv)
      .join(',')
  })
  return [header, ...rows].join('\r\n')
}

// Typed facts (refocus 4G.1): a supplier, a reference, a date, kept as written.
const FACT_HEADERS = [
  'fact_id',
  'document_id',
  'name',
  'value',
  'currency',
  'value_type',
  'trust_tier',
  'trust_label',
  'source_text',
  'audit_hash',
]

export interface ExportFact {
  id: string
  documentId: string | null
  name: string
  value: string | null
  currency: string | null
  valueType: string
  trustTier: string
  sourceText: string | null
  auditHash: string
}

export function formatFactsAsCSV(facts: readonly ExportFact[]): string {
  const rows = facts.map(f =>
    [
      f.id,
      f.documentId,
      f.name,
      f.value,
      f.currency,
      f.valueType,
      f.trustTier,
      trustLabelOf(f.trustTier),
      f.sourceText,
      f.auditHash,
    ]
      .map(escapeCsv)
      .join(','),
  )
  return [FACT_HEADERS.join(','), ...rows].join('\n') + '\n'
}
