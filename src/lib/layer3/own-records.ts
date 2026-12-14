// Layer 3. The one set of filters for an organisation's own records, used by the
// Records screen and by its download (refocus 4A.2), so the two always agree.
// Read-only. Pure: builds the query, runs nothing.

import { z } from 'zod'
import { TrustTier, type Prisma } from '@prisma/client'
import { domainSchema } from '@/lib/constants'
import { periodOverlapWhere } from './period-filter'

export interface OwnRecordsParams {
  domain?: string | null
  tier?: string | null
  from?: string | null
  to?: string | null
  record?: string | null
}

/** A day from the address bar, or null when it is not one. */
export const isoDay = (raw: string | null | undefined) =>
  raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : null

/**
 * The signed-in organisation's active records, narrowed by what the address bar
 * asks for. An unrecognised domain or tier means "no filter", which is what an
 * unreadable address should do; it is never handed to the database as is.
 */
export function ownRecordsWhere(
  entityId: string,
  params: OwnRecordsParams,
  /** Narrowings by supplier, product, site or reference (refocus 4E.5, record-scope.ts). */
  scopes: readonly Prisma.DataRecordWhereInput[] = [],
) {
  const domain = domainSchema.safeParse(params.domain)
  const tier = z.nativeEnum(TrustTier).safeParse(params.tier)
  return {
    entityId,
    isActive: true,
    ...(params.record ? { id: params.record } : {}),
    ...(domain.success ? { domain: domain.data } : {}),
    ...(tier.success ? { trustTier: tier.data } : {}),
    ...periodOverlapWhere(isoDay(params.from), isoDay(params.to)),
    ...(scopes.length ? { AND: [...scopes] } : {}),
  }
}
