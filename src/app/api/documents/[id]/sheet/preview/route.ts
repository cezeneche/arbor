// What saving a sheet with this mapping would do, before anything is saved
// (refocus 4B.6): how many rows, a sample of them with each value's cell, and
// every row that would not be saved with the reason.
import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { fieldLabel } from '@/lib/layer3/field-label'
import { planSheetRows } from '@/lib/layer2/sheet-save'
import { sheetRowsFor } from '@/lib/sheets/read-sheet'
import { mappingProblem, sheetRequestSchema } from '@/lib/sheets/sheet-request'
import { loadSheetDocument } from '../load'

const SAMPLE_ROWS = 20

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params

  const parsed = sheetRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)
  const loaded = await loadSheetDocument(id, entityId)
  if ('error' in loaded) return err(loaded.error, loaded.code, loaded.status)
  const problem = mappingProblem(loaded.document.documentType, parsed.data.mapping)
  if (problem) return err(problem, 'MAPPING_ERROR', 400)

  const rows = sheetRowsFor(
    await loaded.bytes(),
    loaded.kind,
    parsed.data.sheet,
    { columns: parsed.data.mapping.map(m => ({ ...m, header: '' })) },
    parsed.data.keepRepeats,
  )
  if ('unreadable' in rows) return err(rows.unreadable, 'UNREADABLE', 400)
  const { planned, problems } = planSheetRows({
    documentType: loaded.document.documentType,
    documentId: id,
    sheet: parsed.data.sheet,
    rows: rows.rows,
  })
  const byRow = new Map(rows.rows.map(r => [r.row, r]))

  return ok({
    toSave: planned.length,
    // Rows are numbered as the person's spreadsheet numbers them.
    problems: problems.map(p => ({ row: p.row + 1, why: p.why })),
    skipped: rows.skipped.map(s => ({ row: s.row + 1, role: s.role, why: s.why })),
    sample: planned.slice(0, SAMPLE_ROWS).map(p => ({
      row: p.row + 1,
      values: [
        ...Object.entries(byRow.get(p.row)!.values).map(([field, v]) => ({
          label: field === 'period' ? 'Period' : fieldLabel(field),
          text: v.text,
          ref: v.ref,
        })),
        ...byRow
          .get(p.row)!
          .unorganised.map(u => ({ label: u.header || 'Not organised yet', text: u.text, ref: u.ref })),
      ],
    })),
  })
}
