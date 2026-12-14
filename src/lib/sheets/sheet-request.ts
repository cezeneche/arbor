// What a person sends to preview or save a sheet: which sheet, the column
// mapping they confirmed, and any rows they said are not repeats after all.
// Checked here once for both routes (refocus 4B.5–4B.7).
import { z } from 'zod'
import { mappableFields } from '@/lib/extraction/column-mapping'

export const sheetRequestSchema = z.object({
  sheet: z.string().min(1),
  mapping: z.array(z.object({ column: z.number().int().min(0), field: z.string().nullable() })).min(1),
  keepRepeats: z.array(z.number().int().min(0)).default([]),
})

export type SheetRequest = z.infer<typeof sheetRequestSchema>

/** Why a mapping cannot be used, or null. A field may be given to one column only. */
export function mappingProblem(documentType: string, mapping: SheetRequest['mapping']): string | null {
  const allowed = new Set(mappableFields(documentType))
  const seen = new Set<string>()
  for (const m of mapping) {
    if (m.field === null) continue
    if (!allowed.has(m.field)) return `"${m.field}" is not something this kind of document holds.`
    if (seen.has(m.field)) return 'Two columns are set to the same thing. Choose one.'
    seen.add(m.field)
  }
  return null
}
