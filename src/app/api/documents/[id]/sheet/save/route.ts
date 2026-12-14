// Save a sheet's rows (refocus 4B.7), and how far a save has got.
//
// POST starts the save in the background (save-sheet), which writes the rows
// in batches that can resume. Sent again for a save that stopped, with the same
// columns, it resumes; rows already saved are skipped. A different mapping
// while a save is under way is refused: half the rows would be read one way
// and half another.
import { NextRequest } from 'next/server'
import type { DocumentType, Prisma } from '@prisma/client'
import { rememberedColumns } from '@/lib/sheets/remembered'
import type { SheetSummary } from '@/lib/sheets/read-sheet'
import { getSessionUser } from '@/lib/session'
import { requireAuth, requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { inngest } from '@/inngest/client'
import { mappingProblem, sheetRequestSchema, type SheetRequest } from '@/lib/sheets/sheet-request'
import type { SaveSheetRequest } from '@/inngest/functions/save-sheet'
import { loadSheetDocument } from '../load'

const sameRequest = (a: SheetRequest, b: SheetRequest) =>
  a.sheet === b.sheet &&
  JSON.stringify(a.mapping) === JSON.stringify(b.mapping) &&
  JSON.stringify([...a.keepRepeats].sort()) === JSON.stringify([...b.keepRepeats].sort())

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params

  const parsed = sheetRequestSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)
  const loaded = await loadSheetDocument(id, entityId)
  if ('error' in loaded) return err(loaded.error, loaded.code, loaded.status)
  if (loaded.document.status === 'ACCEPTED')
    return err('This sheet is already saved.', 'ALREADY_CONFIRMED', 409)
  if (loaded.document.status === 'WITHDRAWN')
    return err('This document was removed', 'DOCUMENT_WITHDRAWN', 409)
  const problem = mappingProblem(loaded.document.documentType, parsed.data.mapping)
  if (problem) return err(problem, 'MAPPING_ERROR', 400)

  const job = await prisma.extractionJob.findFirst({
    where: { documentId: id },
    orderBy: { startedAt: 'desc' },
    select: { id: true, rawOutput: true },
  })
  if (!job) return err('This sheet has not been read yet.', 'NOT_READ', 409)
  const raw = (job.rawOutput ?? {}) as { saving?: SheetRequest }
  if (raw.saving && !sameRequest(raw.saving, parsed.data)) {
    return err(
      'This sheet is already being saved with other columns. Wait for it to finish.',
      'ALREADY_SAVING',
      409,
    )
  }
  // Remembered for the next file of this layout (4B.5): a new confirmation
  // replaces the active one and keeps it. Not on a resume: nothing changed.
  const sheet = ((raw as { sheets?: SheetSummary[] }).sheets ?? []).find(s => s.name === parsed.data.sheet)
  await prisma.$transaction(async tx => {
    if (sheet && !raw.saving) {
      const where = {
        ownerEntityId: entityId,
        documentType: loaded.document.documentType as DocumentType,
        layoutKey: sheet.layoutKey,
        isActive: true,
      }
      await tx.layoutMapping.updateMany({ where, data: { isActive: false } })
      await tx.layoutMapping.create({
        data: {
          ...where,
          columns: rememberedColumns(sheet, parsed.data.mapping) as unknown as Prisma.InputJsonValue,
          confirmedById: session.user!.id!,
        },
      })
    }
    await tx.extractionJob.update({
      where: { id: job.id },
      data: { rawOutput: { ...raw, saving: parsed.data } as unknown as Prisma.InputJsonValue },
    })
  })

  const data: SaveSheetRequest = {
    documentId: id,
    entityId,
    userId: session.user!.id!,
    sheet: parsed.data.sheet,
    mapping: parsed.data.mapping.map(m => ({ ...m, header: '' })),
    keepRepeats: parsed.data.keepRepeats,
  }
  await inngest.send({ name: 'sheet/save.requested', data })
  return ok({ started: true }, 202)
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireAuth()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params
  const document = await prisma.document.findUnique({
    where: { id },
    select: { entityId: true, status: true },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)
  const saved = await prisma.event.count({
    where: { documentId: id, isActive: true, kind: 'SPREADSHEET_ROW' },
  })
  return ok({ saved, done: document.status === 'ACCEPTED' })
}
