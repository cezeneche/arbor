// Which records a share shows. Layer 3, read-only.
//
// A share is a frozen submission: the records it was issued with, which its
// integrity hash covers. A figure corrected afterwards is superseded, not
// edited, so the issued record is still there to show, marked as corrected.
// Shares issued before snapshots existed are marked as such and keep the live
// scope they were created with. The mark is explicit because an empty record
// list cannot tell the two apart: a snapshot of an empty scope read as legacy
// began showing every record added to that scope afterwards.
import type { DataDomain, Prisma } from '@prisma/client'

export interface ShareScope {
  entityId: string
  isSnapshot: boolean
  recordIds: string[]
  domain: DataDomain | null
  periodStart: Date | null
  periodEnd: Date | null
}

export function isFrozenShare(share: Pick<ShareScope, 'isSnapshot' | 'recordIds'>): boolean {
  return share.isSnapshot
}

export function shareRecordWhere(share: ShareScope): Prisma.DataRecordWhereInput {
  if (isFrozenShare(share)) return { entityId: share.entityId, id: { in: share.recordIds } }
  return {
    entityId: share.entityId,
    isActive: true,
    ...(share.domain ? { domain: share.domain } : {}),
    ...(share.periodStart ? { periodStart: { gte: share.periodStart } } : {}),
    ...(share.periodEnd ? { periodEnd: { lte: share.periodEnd } } : {}),
  }
}

/**
 * Which typed facts a share shows (refocus 4G.1): exactly those it was issued
 * with, which went out with its records. A share issued before facts were
 * frozen has none, and shows none: what it froze. Null means show nothing.
 */
export function shareFactWhere(share: { entityId: string; factIds: string[] }): Prisma.FactWhereInput | null {
  if (share.factIds.length === 0) return null
  return { entityId: share.entityId, id: { in: share.factIds } }
}
