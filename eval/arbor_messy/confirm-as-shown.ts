// Shared by the live run and the replay: ExtractionReview.handleConfirm and the
// confirm route, using their own functions, without the write.
import { recordUnit } from '@/lib/review/record-unit'
import { isRecordProducingField } from '@/lib/review/confirm-split'
import { confirmFieldErrors, missingDocumentDateError, netAboveGrossErrors, ownershipQuestion } from '@/lib/layer2/confirm/check'
import { duplicateCandidates, prepareFields } from '@/lib/layer2/confirm/prepare'
import { findDuplicates } from '@/lib/layer2/duplicate-check'
import { documentIdentity } from '@/lib/layer2/confirm/identity'
import { factsFromConfirmed } from '@/lib/layer2/confirm/facts'
import { parseLineItems, planLineItems } from '@/lib/layer2/confirm/lines'
import { planSheetRows } from '@/lib/layer2/sheet-save'
import { sheetRowsFor, type SheetSummary } from '@/lib/sheets/read-sheet'
import type { TableKind } from '@/lib/extraction/table-reader'
import { canonicaliseMeasurement } from '@/lib/layer2/canonical-measurement'
import { reviewTier } from '@/lib/layer2/review-tier'
import { cbamSwitchedOn, isCbamRelevant } from '@/lib/nucleos/cbam-relevance'
import { buildCasePayload } from '@/lib/nucleos/case-payload'
import { documentPeriod } from '@/lib/review/review-policy'
import { DOMAIN_BY_DOCUMENT_TYPE } from '@/lib/constants'

type Any = any

/** What saving the review screen unchanged would do: ExtractionReview.handleConfirm + the confirm route, without the write. */
export function confirmAsShown(documentType: string, extracted: Any[], priors: Any[], entityName: string) {
  const values: Record<string, string> = {}
  for (const f of extracted) if (f.rawValue !== null && f.rawValue !== '') values[f.fieldName] = f.rawValue
  const cbam = isCbamRelevant(documentType)
  const period = documentPeriod(values, { documentType: documentType })
  const hasFigures = extracted.some((f: Any) => values[f.fieldName] && isRecordProducingField(f.fieldName))
  // As ExtractionReview does (refocus 4C.5): only figures need the dates they cover.
  if (hasFigures && !period) return { outcome: 'asks for the dates', reason: 'the document states none that can be read' }
  const periodStart = period?.periodStart ?? new Date()
  const periodEnd = period?.periodEnd ?? new Date()
  const domain: Any = DOMAIN_BY_DOCUMENT_TYPE[documentType]
  const fields: Any[] = extracted
    .filter((f: Any) => values[f.fieldName] && isRecordProducingField(f.fieldName))
    .map((f: Any) => ({ fieldName: f.fieldName, confirmedValue: values[f.fieldName], confirmedUnit: recordUnit(f.fieldName, f.rawUnit, values) ?? undefined, domain, periodStart: periodStart.toISOString(), periodEnd: periodEnd.toISOString(), sourceText: f.sourceText || undefined, confidenceScore: f.confidenceScore }))
  if (fields.length === 0 && Object.keys(values).length === 0) return { outcome: 'refused', reason: 'There is nothing to save yet.' }
  const errors = confirmFieldErrors(documentType, cbam, fields)
  if (errors.length) return { outcome: 'refused', reason: errors.map((e: Any) => `${e.fieldName}: ${e.message}`).join(' | ') }
  const confirmed = new Map(Object.entries(values))
  const missing = missingDocumentDateError(documentType, cbam, confirmed)
  if (missing) return { outcome: 'refused', reason: missing.message }
  // As the confirm route does (refocus 4A.4).
  const massErrors = netAboveGrossErrors(confirmed)
  if (massErrors.length) return { outcome: 'refused', reason: massErrors.map((e: Any) => `${e.fieldName}: ${e.message}`).join(' | ') }
  // As the confirm route does (refocus 4A.3): addressed to someone else, it asks.
  const ownership = ownershipQuestion(confirmed, entityName)
  if (ownership) return { outcome: 'asks whose it is', reason: `This is addressed to ${ownership.addressedTo}. Is it yours?` }
  const prepared = prepareFields(fields)
  // As the confirm route does (refocus 4C.4).
  const identity = documentIdentity(documentType, confirmed, { start: periodStart, end: periodEnd })
  const duplicates = findDuplicates(duplicateCandidates(prepared, cbam).map((c: Any) => ({ ...c, identity: identity?.identity ?? null })), priors)
  const tier = reviewTier({ documentType: documentType, cbam, hasExtraction: true, extracted: new Map(extracted.map((f: Any) => [f.fieldName, f.rawValue])), confirmed, sourceText: new Map(extracted.map((f: Any) => [f.fieldName, f.sourceText])), entityName: entityName, recordPeriodEnds: fields.length ? fields.map(f => f.periodEnd) : [new Date().toISOString()] })
  // As the confirm route does (refocus 4C.5, 4C.6): every other value is kept as a typed fact.
  const facts = factsFromConfirmed({ confirmed, extracted: new Map(extracted.map((f: Any) => [f.fieldName, { rawValue: f.rawValue, sourceText: f.sourceText, confidenceScore: f.confidenceScore }])), documentTier: tier }).facts.map((f: Any) => ({ name: f.name, value: f.value.text ?? f.value.date?.toISOString() ?? null, tier: f.trustTier }))
  const records = prepared.map((p: Any) => { const c = canonicaliseMeasurement(p.siValue, p.siUnit); return { fieldName: p.field.fieldName, value: c.value, unit: c.unit, periodStart: p.periodStart, periodEnd: p.periodEnd } })
  // As the confirm route does (refocus 4E.1): each line of a goods document is saved as its own figure.
  const lineField = extracted.find((f: Any) => f.fieldName === 'line_items')
  const lines = planLineItems({ documentType, documentId: 'eval', identity: identity?.identity ?? null, lines: parseLineItems(values.line_items), readLines: parseLineItems(lineField?.rawValue), source: lineField?.sourceText ?? null, period: period ? { start: period.periodStart, end: period.periodEnd } : null, documentTier: tier })
  if (lines.problems.length) return { outcome: 'refused', reason: lines.problems.map((p: Any) => p.why).join(' ') }
  for (const g of lines.groups) for (const r of g.records) { const c = canonicaliseMeasurement(r.value, r.unit); records.push({ fieldName: r.fieldName, value: c.value, unit: c.unit, periodStart: r.periodStart, periodEnd: r.periodEnd }) }
  // As the confirm route does: no case while CBAM is switched off (refocus 2.3).
  const casePayload = cbam && cbamSwitchedOn() ? buildCasePayload({ confirmed, jurisdiction: 'UK' as Any, reportingPeriodEnd: documentPeriod(values, { documentType: documentType })!.periodEnd }) : null
  return { outcome: duplicates.length ? 'asks about duplicates' : 'saved', tier, duplicates: duplicates.map((d: Any) => d.priorSummary), records, facts, casePayload }
}


/** What saving a sheet with its suggested columns would do: SheetReview's Save, without the write (refocus 4B.6). */
export function sheetAsShown(bytes: Uint8Array, kind: TableKind, documentType: string, sheets: SheetSummary[]) {
  const sheet = sheets[0]
  if (sheet.suggestion.question) return { outcome: 'asks which column', reason: sheet.suggestion.question }
  const rows = sheetRowsFor(bytes, kind, sheet.name, sheet.suggestion)
  if ('unreadable' in rows) return { outcome: 'refused', reason: rows.unreadable }
  const { planned, problems } = planSheetRows({ documentType, documentId: 'eval', sheet: sheet.name, rows: rows.rows })
  const records = planned.flatMap(p => p.records.map(r => { const c = canonicaliseMeasurement(r.value, r.unit); return { fieldName: r.fieldName, value: c.value, unit: c.unit, periodStart: r.periodStart.toISOString(), periodEnd: r.periodEnd.toISOString() } }))
  const facts = planned.flatMap(p => p.facts.map((f: Any) => ({ name: f.name, value: f.value.text ?? f.value.date?.toISOString() ?? null, tier: f.trustTier })))
  return { outcome: planned.length ? 'saved' : 'refused', tier: 'B', duplicates: [], records, facts, problems, casePayload: null }
}
