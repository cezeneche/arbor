// A document's lines as what Arbor saves (refocus 4E.1). Pure.
//
// Each line is its own event (a delivery line, an invoice line, a purchase),
// with its description as a typed fact and its quantity as a figure, and the
// text of its own row as its source. A line the person changed or added has no
// row to show for itself, so it is Declared, like any typed-in value. A line
// with a problem is held back with its reason and does not block the rest.
//
// A purchase order's quantities are what was ordered, not what arrived: they
// are saved as quantity_ordered, so they are never added to delivered goods.
import type { EventKind, TrustTier } from '@prisma/client'
import { DOMAIN_BY_DOCUMENT_TYPE } from '@/lib/constants'
import { parseNumericValue } from '@/lib/parse-numeric'
import type { DataDomain } from '@prisma/client'
import { isStorableUnit } from '../canonical-measurement'
import type { EventInput, GroupFact, GroupRecord } from '../typed-writer'

export interface LineItem {
  description?: string
  quantity?: string
  unit?: string
  unit_price?: string
}

/**
 * The documents whose lines are goods moving, and the figure each line's
 * quantity is stored as. On any other document (a bill of materials lists
 * quantities per unit of product, a recipe, not activity) a line's quantity
 * is kept as written, never as a figure.
 */
export const LINE_FIGURE: Record<string, string> = {
  DELIVERY_NOTE: 'quantity',
  MATERIAL_INTAKE: 'quantity',
  SUPPLIER_INVOICE: 'quantity',
  PURCHASE_ORDER: 'quantity_ordered',
}

const LINE_KIND: Record<string, EventKind> = {
  DELIVERY_NOTE: 'DELIVERY_LINE',
  MATERIAL_INTAKE: 'DELIVERY_LINE',
  SUPPLIER_INVOICE: 'INVOICE_LINE',
  FREIGHT_INVOICE: 'INVOICE_LINE',
  PURCHASE_ORDER: 'PURCHASE',
}

/** The lines the review sends, as JSON; anything that is not a list of lines is none. */
export function parseLineItems(raw: string | undefined | null): LineItem[] {
  if (!raw?.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object' && !Array.isArray(l))
      .map(l => {
        const text = (k: string) =>
          typeof l[k] === 'string' || typeof l[k] === 'number' ? String(l[k]).trim() : undefined
        const item: LineItem = {}
        for (const k of ['description', 'quantity', 'unit', 'unit_price'] as const) {
          const v = text(k)
          if (v) item[k] = v
        }
        return item
      })
      .filter(l => Object.keys(l).length > 0)
  } catch {
    return []
  }
}

const same = (a: LineItem | undefined, b: LineItem) =>
  !!a &&
  (a.description ?? '') === (b.description ?? '') &&
  (a.quantity ?? '') === (b.quantity ?? '') &&
  (a.unit ?? '') === (b.unit ?? '')

export interface PlannedLine {
  event: Omit<EventInput, 'entityId' | 'documentId' | 'submittedById'>
  facts: GroupFact[]
  records: GroupRecord[]
}

export function planLineItems(input: {
  documentType: string
  documentId: string
  /** The document's identity; its lines are numbered under it. */
  identity: string | null
  /** The lines as the person confirmed them. */
  lines: readonly LineItem[]
  /** The lines as they were read, to tell a line read from the page from one typed in. */
  readLines: readonly LineItem[]
  /** The table's text as read: its heading row, then one row per line. */
  source: string | null
  period: { start: Date; end: Date } | null
  documentTier: TrustTier
}): { groups: PlannedLine[]; problems: { line: number; why: string }[] } {
  const domain = (DOMAIN_BY_DOCUMENT_TYPE[input.documentType] ?? 'MATERIALS') as DataDomain
  const kind = LINE_KIND[input.documentType] ?? 'OTHER'
  const fieldName = LINE_FIGURE[input.documentType] ?? null
  const rows = input.source?.split('\n').slice(1) ?? []
  const base = input.identity ?? `document:${input.documentId}`

  if (fieldName && !input.period && input.lines.some(l => l.quantity)) {
    return {
      groups: [],
      problems: [{ line: 0, why: 'Add the date these lines were delivered or ordered before saving.' }],
    }
  }

  const groups: PlannedLine[] = []
  const problems: { line: number; why: string }[] = []
  input.lines.forEach((line, i) => {
    const n = i + 1
    const row = rows[i]?.trim() || null
    // Read from the page, unchanged, with its own row to show: as trusted as
    // the document. Changed or added by the person: Declared.
    const fromPage = row !== null && same(input.readLines[i], line)
    const trustTier: TrustTier = fromPage && input.documentTier === 'A' ? 'A' : 'B'
    const extractionMethod = fromPage ? ('DOCUMENT_AI' as const) : ('MANUAL_ENTRY' as const)
    const sourceText = fromPage ? row! : undefined

    const records: GroupRecord[] = []
    if (line.quantity && fieldName) {
      const value = parseNumericValue(line.quantity)
      if (value === null) {
        problems.push({ line: n, why: `Line ${n}: the quantity "${line.quantity}" is not a number.` })
        return
      }
      if (!line.unit) {
        problems.push({ line: n, why: `Line ${n}: the quantity ${line.quantity} has no unit.` })
        return
      }
      if (!isStorableUnit(line.unit)) {
        problems.push({ line: n, why: `Line ${n}: Arbor does not know the unit "${line.unit}".` })
        return
      }
      records.push({
        domain,
        fieldName,
        value,
        unit: line.unit,
        originalValue: value,
        originalUnit: line.unit,
        periodStart: input.period!.start,
        periodEnd: input.period!.end,
        trustTier,
        extractionMethod,
        sourceText,
        confidenceScore: 1,
      })
    }

    const fact = (name: string, text: string): GroupFact => ({
      name,
      value: { type: 'TEXT', text },
      sourceText: sourceText ?? null,
      confidenceScore: 1,
      trustTier,
      extractionMethod,
    })
    const facts: GroupFact[] = []
    if (line.description) facts.push(fact('line_description', line.description))
    if (line.quantity && !fieldName) {
      facts.push(fact('line_quantity', [line.quantity, line.unit].filter(Boolean).join(' ')))
    }
    if (line.unit_price) facts.push(fact('line_unit_price', line.unit_price))

    groups.push({
      event: {
        kind,
        identity: `${base}|line:${n}`,
        lineIndex: i,
        periodStart: input.period?.start ?? null,
        periodEnd: input.period?.end ?? null,
        sourceRef: row ? { line: n, row } : null,
      },
      facts,
      records,
    })
  })
  return { groups, problems }
}
