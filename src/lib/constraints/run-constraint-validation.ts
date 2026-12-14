// Physical checks on a saved document (refocus 4F.3). Runs after a document is
// confirmed and its records are written: groups the document's stored records,
// checks them against the physical constraints (non-negativity, percentages,
// the emissions balance, plausible sector intensity), and raises any violation
// as a non-blocking ValidationFlag for human review.
//
// The checks run here, in TypeScript (./physical-checks.ts, the same answers as
// the brain gave), so they run whether or not the brain is up. Before 4F.3 they
// were a call to the brain, and silent whenever it was down.

import { prisma } from '@/lib/prisma'
import { groupRecordsByDocument, type RecordRow } from './group-records'
import { planConstraintFlags, dedupeNewFlags, type RecordRef, type PlannedFlag } from './plan-flags'
import { checkPhysical } from './physical-checks'
import { stampFlagOwnership } from '@/lib/stewardship/route-flags'

/**
 * Check a document's stored records against the physical constraints and write a
 * ValidationFlag for each violation. Returns the flags planned (empty on a clean
 * document) so callers such as the auto-accept gate can react to whether any
 * physics violation was found.
 */
export async function runConstraintValidation(documentId: string): Promise<PlannedFlag[]> {
  const records = await prisma.dataRecord.findMany({
    where: { documentId, isActive: true },
    select: {
      id: true,
      fieldName: true,
      value: true,
      entityId: true,
      entity: { select: { sector: true } },
    },
  })

  if (records.length === 0) return []

  const rows: RecordRow[] = records.map(r => ({
    documentId,
    fieldName: r.fieldName,
    value: r.value,
    sector: r.entity?.sector ?? null,
  }))
  const refs: RecordRef[] = records.map(r => ({
    documentId,
    fieldName: r.fieldName,
    dataRecordId: r.id,
  }))

  const inputs = groupRecordsByDocument(rows)
  if (inputs.length === 0) return []

  const results = checkPhysical(inputs)

  const flags = planConstraintFlags(results, refs)
  if (flags.length === 0) return []

  // Idempotent write: skip flags already persisted for these records, so an inngest
  // step retry (this runs inside a retrying step on the auto-accept path) cannot
  // duplicate rows — ValidationFlag has no unique constraint to lean on. We still
  // return the full planned set so the caller's reroute decision is unaffected by
  // what was already written on a prior attempt.
  const existing = await prisma.validationFlag.findMany({
    where: {
      dataRecordId: { in: refs.map(r => r.dataRecordId) },
      flagType: 'INTERNAL_INCONSISTENCY',
    },
    select: { dataRecordId: true, message: true },
  })
  const toWrite = dedupeNewFlags(flags, existing)
  if (toWrite.length > 0) {
    // Route each flag to the steward for its record's domain (falling back to an
    // entity admin) and stamp a proportionate deadline. A physics violation nobody
    // owns is a finding, not a control.
    const owned = await stampFlagOwnership(toWrite, records[0].entityId)
    await prisma.validationFlag.createMany({ data: owned })
  }
  return flags
}
