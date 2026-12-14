// Layer 2 — a sheet's rows as what Arbor saves (refocus 4B.4–4B.8).
//
// Each data row is one event (kind SPREADSHEET_ROW) with its facts and its
// figures, written by writeEventGroup. Every value's source text names its
// sheet and cell ("Deliveries Q1!E5: 6.75"), so its place is inside the audit
// entry (4B.4). A row that cannot be saved is held back with its reason and
// does not block the rest (4B.6).
//
// Trust tier: Declared, always. A spreadsheet or export is a company's own
// record, not a supporting document, so nothing from one is Verified by any
// route (owner decision O4, 13 December 2026; 4B.8).
import { assertRecordCapacity } from '@/lib/plan-guard'
import { DOMAIN_BY_DOCUMENT_TYPE } from '@/lib/constants'
import { fieldLabel } from '@/lib/layer3/field-label'
import { NON_NEGATIVE_FIELDS, NUMERIC_FIELDS } from '@/lib/review/review-policy'
import type { CellValue, RowValues } from '@/lib/extraction/column-mapping'
import { PERIOD } from '@/lib/extraction/column-mapping'
import type { DataDomain, Prisma } from '@prisma/client'
import { isStorableUnit } from './canonical-measurement'
import { howStored } from './confirm/facts'
import { writeEventGroup, type EventInput, type GroupFact, type GroupRecord } from './typed-writer'

export interface PlannedRow {
  row: number
  event: Omit<EventInput, 'entityId' | 'documentId' | 'submittedById'>
  facts: GroupFact[]
  records: GroupRecord[]
}

/** One spelling for a heading as a fact's name: "Supplier Code" → unorganised_supplier_code. */
function unorganisedName(header: string, ref: string): string {
  const slug = header
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
  return slug
    ? `unorganised_${slug}`
    : `unorganised_column_${ref.replace(/^.*!/, '').replace(/\d+$/, '').toLowerCase()}`
}

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const placeOf = (ref: string) => {
  const i = ref.lastIndexOf('!')
  return { sheet: ref.slice(0, i), cell: ref.slice(i + 1) }
}

export function planSheetRows(input: {
  documentType: string
  documentId: string
  sheet: string
  rows: readonly RowValues[]
}): { planned: PlannedRow[]; problems: { row: number; why: string }[] } {
  const domain = (DOMAIN_BY_DOCUMENT_TYPE[input.documentType] ?? 'COMPLIANCE') as DataDomain
  const planned: PlannedRow[] = []
  const problems: { row: number; why: string }[] = []

  rows: for (const r of input.rows) {
    const figures = Object.entries(r.values).filter(([f]) => NUMERIC_FIELDS.has(f))
    if (figures.length > 0 && !r.period) {
      problems.push({
        row: r.row,
        why: 'No date on this row, so its figures cannot be filed under a period.',
      })
      continue
    }

    const records: GroupRecord[] = []
    for (const [field, v] of figures) {
      const label = fieldLabel(field).toLowerCase()
      if (v.number === undefined) {
        problems.push({ row: r.row, why: `The ${label} "${v.text}" is not a number.` })
        continue rows
      }
      if (!v.unit) {
        problems.push({ row: r.row, why: `The ${label} ${v.text} has no unit.` })
        continue rows
      }
      if (!isStorableUnit(v.unit)) {
        problems.push({ row: r.row, why: `Arbor does not know the unit "${v.unit}" in ${v.ref}.` })
        continue rows
      }
      if (v.number < 0 && NON_NEGATIVE_FIELDS.includes(field)) {
        problems.push({ row: r.row, why: `The ${label} in ${v.ref} is below nothing.` })
        continue rows
      }
      records.push({
        domain,
        fieldName: field,
        value: v.number,
        unit: v.unit,
        originalValue: v.number,
        originalUnit: v.unit,
        periodStart: day(r.period!.start),
        periodEnd: day(r.period!.end),
        trustTier: 'B',
        extractionMethod: 'DOCUMENT_AI',
        sourceText: `${v.ref}: ${v.text}`,
        confidenceScore: 1,
      })
    }

    const facts: GroupFact[] = []
    const fact = (name: string, v: CellValue, value: GroupFact['value']) =>
      facts.push({
        name,
        value,
        sourceText: `${v.ref}: ${v.text}`,
        sourceRef: placeOf(v.ref),
        confidenceScore: 1,
        trustTier: 'B',
        extractionMethod: 'DOCUMENT_AI',
      })
    for (const [field, v] of Object.entries(r.values)) {
      // The unit belongs to its figure, and the period to the event.
      if (NUMERIC_FIELDS.has(field) || field === 'unit' || field === PERIOD) continue
      const how = howStored(field)
      if (how.as !== 'fact') continue
      if (how.valueType === 'DATE' && v.date) fact(field, v, { type: 'DATE', date: day(v.date) })
      else fact(field, v, { type: how.valueType === 'DATE' ? 'TEXT' : how.valueType, text: v.text.trim() })
    }
    for (const u of r.unorganised) {
      fact(
        unorganisedName(u.header, u.ref),
        { text: u.text, ref: u.ref },
        { type: 'TEXT', text: u.text.trim() },
      )
    }

    planned.push({
      row: r.row,
      event: {
        kind: 'SPREADSHEET_ROW',
        identity: `row:${input.documentId}|${input.sheet}|${r.row}`,
        lineIndex: r.row,
        periodStart: r.period ? day(r.period.start) : null,
        periodEnd: r.period ? day(r.period.end) : null,
        sourceRef: { sheet: input.sheet, row: r.row + 1 },
      },
      facts,
      records,
    })
  }
  return { planned, problems }
}

/** The sheet would take the organisation past its plan's record allowance. */
export class SheetOverCapacity extends Error {}

/**
 * One batch of planned rows, inside the caller's serializable transaction.
 * A row already saved for this document (a retry after an interruption) is
 * skipped, so no row is ever saved twice (4B.7). Returns how many it wrote.
 */
export async function writeSheetBatch(
  tx: Prisma.TransactionClient,
  b: { entityId: string; documentId: string; userId: string; rows: readonly PlannedRow[] },
): Promise<number> {
  const existing = await tx.event.findMany({
    where: {
      documentId: b.documentId,
      isActive: true,
      identity: { in: b.rows.map(r => r.event.identity) },
    },
    select: { identity: true },
  })
  const done = new Set(existing.map(e => e.identity))
  const todo = b.rows.filter(r => !done.has(r.event.identity))
  const adding = todo.reduce((n, r) => n + r.records.length, 0)
  const capacity = await assertRecordCapacity(b.entityId, adding, tx)
  if (!capacity.allowed) throw new SheetOverCapacity(capacity.reason)
  for (const r of todo) {
    await writeEventGroup(tx, {
      event: { ...r.event, entityId: b.entityId, documentId: b.documentId, submittedById: b.userId },
      facts: r.facts,
      records: r.records,
    })
  }
  return todo.length
}
