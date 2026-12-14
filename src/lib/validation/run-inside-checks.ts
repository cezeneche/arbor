// Checks inside one saved document (refocus 4F.1). Reads the document's active
// records and its latest reading's checks, and raises each problem as a
// ValidationFlag for a person to look at. Flags only: no figure is written or
// changed. Runs after the confirmation commits, so it can never undo a save,
// and is idempotent, so a retry adds nothing.
import { prisma } from '@/lib/prisma'
import { stampFlagOwnership } from '@/lib/stewardship/route-flags'
import { planInsideFlags, type InsideFlag } from './inside-document'

export async function runInsideChecks(documentId: string, today: Date = new Date()) {
  const records = await prisma.dataRecord.findMany({
    where: { documentId, isActive: true },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      entityId: true,
      domain: true,
      fieldName: true,
      value: true,
      unit: true,
      originalValue: true,
      originalUnit: true,
      periodStart: true,
      periodEnd: true,
    },
  })
  if (records.length === 0) return []

  const job = await prisma.extractionJob.findFirst({
    where: { documentId },
    orderBy: { startedAt: 'desc' },
    select: { rawOutput: true },
  })
  const fromReading = ((job?.rawOutput as { checks?: InsideFlag[] } | null)?.checks ?? []).filter(
    f => f && typeof f.message === 'string',
  )

  const planned = planInsideFlags(
    records.map(r => ({
      ...r,
      value: Number(r.value),
      originalValue: r.originalValue === null ? null : Number(r.originalValue),
    })),
    fromReading,
    today,
  )
  if (planned.length === 0) return []

  const existing = await prisma.validationFlag.findMany({
    where: { dataRecordId: { in: records.map(r => r.id) } },
    select: { dataRecordId: true, message: true },
  })
  const seen = new Set(existing.map(e => `${e.dataRecordId}\u0000${e.message}`))
  const toWrite = planned.filter(p => !seen.has(`${p.dataRecordId}\u0000${p.message}`))
  if (toWrite.length > 0) {
    const owned = await stampFlagOwnership(toWrite, records[0].entityId)
    await prisma.validationFlag.createMany({ data: owned })
  }
  return planned
}
