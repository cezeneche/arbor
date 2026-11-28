import { getSessionUser } from '@/lib/session'
import { headers } from 'next/headers'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { shareState } from '@/lib/shares/share-status'
import { BackLink } from '@/components/BackLink'
import { SharesManager } from '@/components/SharesManager'

export default async function SharesPage() {
  const session = await requirePageSession()
  const entityId = getSessionUser(session).entityId as string

  const [shares, hdrs] = await Promise.all([
    prisma.sharedExport.findMany({ where: { entityId }, orderBy: { createdAt: 'desc' } }),
    headers(),
  ])

  const host = hdrs.get('x-forwarded-host') ?? hdrs.get('host') ?? ''
  const proto = hdrs.get('x-forwarded-proto') ?? 'https'
  const origin = host ? `${proto}://${host}` : ''

  // No token here — the raw token exists only at creation; listed shares can't
  // reconstruct their link (shown once). state/revoke still work by id.
  const initial = shares.map(s => ({
    id: s.id,
    domain: s.domain,
    periodStart: s.periodStart?.toISOString() ?? null,
    periodEnd: s.periodEnd?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt?.toISOString() ?? null,
    revokedAt: s.revokedAt?.toISOString() ?? null,
    state: shareState(s),
  }))

  return (
    <div style={{ width: '100%' }}>
      <BackLink current="Shared links" />
      <h1 style={textStyles.pageTitle}>Shared links</h1>
      <p
        style={{
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          color: colours.textSecondary,
          margin: `${spacing[1]} 0 ${spacing[4]}`,
          maxWidth: '640px',
        }}
      >
        Share a set of your records as a link. Whoever opens it sees the records, whether each is Verified,
        Declared or Estimated, and can confirm the data hasn&apos;t been altered. They do not need an Arbor
        account. Revoke any link at any time.
      </p>

      <SharesManager initial={initial} origin={origin} />
    </div>
  )
}
