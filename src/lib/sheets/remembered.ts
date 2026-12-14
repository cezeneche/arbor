// A column mapping a person confirmed, used again for the same layout
// (refocus 4B.5). Pure.
//
// The layout key is the sheet's headings in order, so the same key means the
// same headings. Even so, the remembered columns are checked heading by
// heading before they are used: a mapping is never applied to a sheet it was
// not confirmed for, and never names a field the document type no longer has.
import { mappableFields } from '@/lib/extraction/column-mapping'
import type { SheetSummary } from './read-sheet'

export interface RememberedColumn {
  column: number
  header: string
  field: string | null
}

/** What to remember from a confirmed mapping: every column, with its heading. */
export function rememberedColumns(
  sheet: SheetSummary,
  mapping: readonly { column: number; field: string | null }[],
): RememberedColumn[] {
  const fieldOf = new Map(mapping.map(m => [m.column, m.field]))
  return sheet.columns.map(c => ({ column: c.index, header: c.header, field: fieldOf.get(c.index) ?? null }))
}

/** The sheet with a remembered mapping in place of the suggestion, when it fits exactly. */
export function applyRemembered(
  sheet: SheetSummary,
  documentType: string,
  remembered: readonly RememberedColumn[] | null,
): SheetSummary {
  if (!remembered || remembered.length !== sheet.columns.length) return sheet
  const allowed = new Set(mappableFields(documentType))
  const fits = sheet.columns.every((c, i) => {
    const r = remembered[i]
    return r.column === c.index && r.header === c.header && (r.field === null || allowed.has(r.field))
  })
  if (!fits) return sheet
  return {
    ...sheet,
    remembered: true,
    suggestion: {
      columns: remembered.map(r => ({ column: r.column, header: r.header, field: r.field })),
      question: null,
    },
  }
}
