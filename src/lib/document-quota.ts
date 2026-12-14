// Creating a document within the organisation's upload allowance, and noticing
// a file it already uploaded (refocus 4E.9). One serializable transaction: two
// uploads at once can neither both take the last slot nor both slip past the
// repeat check, because Postgres makes one of them read the other's row.
import type { Prisma } from '@prisma/client'
import { assertUploadAllowed, type PlanGuardClient } from '@/lib/plan-guard'
import { runSerializable, type RunSerializableOptions } from '@/lib/layer2/serializable'

export class UploadQuotaError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'UploadQuotaError'
  }
}

/** The organisation already has this file: ask before keeping it again. */
export class RepeatedFile extends Error {
  constructor(readonly earlier: { id: string; fileName: string; submittedAt: Date }) {
    super('This file was already uploaded.')
    this.name = 'RepeatedFile'
  }
}

export interface RepeatCheck {
  /** The file's SHA-256. */
  contentHash: string
  /** The person said to keep it anyway, or nobody can be asked (email, the API). */
  allowRepeat?: boolean
}

type FindsDocuments = {
  document: {
    findFirst(args: {
      where: Prisma.DocumentWhereInput
      orderBy: { submittedAt: 'asc' }
      select: { id: true; fileName: true; submittedAt: true }
    }): Promise<{ id: string; fileName: string; submittedAt: Date } | null>
  }
}

/**
 * The organisation's earliest copy of a file, by its SHA-256: only its own
 * documents, and not one it withdrew. `before` limits it to copies uploaded
 * earlier than a given document (filling hashes in afterwards).
 */
export function earlierCopy(
  client: FindsDocuments,
  entityId: string,
  contentHash: string,
  before?: { id: string; submittedAt: Date },
) {
  return client.document.findFirst({
    where: {
      entityId,
      contentHash,
      status: { not: 'WITHDRAWN' },
      ...(before ? { id: { not: before.id }, submittedAt: { lte: before.submittedAt } } : {}),
    },
    orderBy: { submittedAt: 'asc' },
    select: { id: true, fileName: true, submittedAt: true },
  })
}

export async function createDocumentWithinQuota(
  data: Prisma.DocumentUncheckedCreateInput,
  opts: Pick<RunSerializableOptions, 'client'> = {},
  repeat?: RepeatCheck,
) {
  return runSerializable(async tx => {
    const check = await assertUploadAllowed(data.entityId, tx as unknown as PlanGuardClient)
    if (!check.allowed) throw new UploadQuotaError(check.reason!)
    let repeatOf: string | null = null
    if (repeat) {
      // Only this organisation's own documents, and not one it removed.
      const earlier = await earlierCopy(tx, data.entityId, repeat.contentHash)
      if (earlier && !repeat.allowRepeat) throw new RepeatedFile(earlier)
      repeatOf = earlier?.id ?? null
    }
    return tx.document.create({
      data: { ...data, ...(repeat ? { contentHash: repeat.contentHash, repeatOf } : {}) },
    })
  }, opts)
}
