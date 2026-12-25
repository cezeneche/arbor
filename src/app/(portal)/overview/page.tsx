// Overview (refocus 4H.10, owner, 25 December 2026): the first screen. What
// needs the person comes first, with one main button; then documents and
// records at a glance; then notices, deadlines, the data saved by area, and the
// latest documents. Read-only: every change happens on Documents or Records.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { overviewSummary } from '@/lib/workspace/overview'
import { recentDocuments } from '@/lib/layer3/recent-documents'
import { InboxList } from '@/components/InboxList'
import { HomeTasks } from '@/components/HomeTasks'
import { EmailNotices } from '@/components/EmailNotices'
import { emailNoticesFor } from '@/lib/layer3/email-notices'
import { loadDashboard } from '@/lib/layer3/dashboard-data'

const card = {
  backgroundColor: colours.surface,
  border: `1px solid ${colours.border}`,
  borderRadius: '8px',
  padding: spacing[3],
}
const linkStyle = { color: colours.navy, textDecoration: 'none', fontWeight: typography.weights.medium }

function Figure({ value, label, href }: { value: number; label: string; href?: string }) {
  const body = (
    <>
      <span
        style={{
          fontSize: typography.sizes.lg,
          fontWeight: typography.weights.medium,
          color: colours.textPrimary,
        }}
      >
        {value.toLocaleString('en-GB')}
      </span>{' '}
      <span
        style={{
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          color: colours.textSecondary,
        }}
      >
        {label}
      </span>
    </>
  )
  return (
    <li style={{ padding: '4px 0' }}>
      {href ? (
        <Link href={href} style={{ textDecoration: 'none' }}>
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  )
}

export default async function OverviewPage() {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const now = new Date()

  const [byStatus, sameFileWaiting, byTier, recent, home, notices] = await Promise.all([
    prisma.document.groupBy({ by: ['status'], where: { entityId }, _count: { _all: true } }),
    prisma.document.count({ where: { entityId, status: 'REVIEW_REQUIRED', repeatOf: { not: null } } }),
    prisma.dataRecord.groupBy({
      by: ['trustTier'],
      where: { entityId, isActive: true },
      _count: { _all: true },
    }),
    recentDocuments(entityId, 5),
    loadDashboard(entityId, user.id as string, now),
    emailNoticesFor(entityId),
  ])
  const tier = (t: string) => byTier.find(r => r.trustTier === t)?._count._all ?? 0
  const s = overviewSummary(
    { byStatus: Object.fromEntries(byStatus.map(r => [r.status, r._count._all])), sameFileWaiting },
    { A: tier('A'), B: tier('B'), C: tier('C') },
  )
  const unassigned = (home?.interventions ?? []).filter(t => !t.ownerId)

  return (
    <div style={{ width: '100%' }}>
      <h1 style={{ ...textStyles.pageTitle, marginBottom: spacing[3] }}>Overview</h1>

      {/* What needs the person, and the one main action. */}
      <div
        style={{
          ...card,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: spacing[2],
          marginBottom: spacing[3],
        }}
      >
        <p
          style={{
            margin: 0,
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.medium,
            color: colours.textPrimary,
          }}
        >
          {s.next.headline}
        </p>
        <Link
          href={s.next.action.href}
          style={{
            padding: '10px 20px',
            backgroundColor: colours.navy,
            color: colours.surface,
            borderRadius: '4px',
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.medium,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {s.next.action.label} →
        </Link>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: spacing[3],
          marginBottom: spacing[3],
        }}
      >
        <section aria-label="Documents" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[1]}` }}>
            <Link href="/documents" style={linkStyle}>
              Documents
            </Link>
          </h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            <Figure value={s.documents.added} label="added" />
            <Figure value={s.documents.saved} label="checked and saved" />
            {s.documents.waiting > 0 && (
              <Figure value={s.documents.waiting} label="waiting for you" href="/documents#review" />
            )}
            {s.documents.sameFile > 0 && (
              <Figure
                value={s.documents.sameFile}
                label="the same file as an earlier one"
                href="/documents?show=duplicates#review"
              />
            )}
            {s.documents.reading > 0 && <Figure value={s.documents.reading} label="being read" />}
            {s.documents.couldNotRead > 0 && (
              <Figure value={s.documents.couldNotRead} label="could not be read" />
            )}
          </ul>
        </section>
        <section aria-label="Records" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[1]}` }}>
            <Link href="/records" style={linkStyle}>
              Records
            </Link>
          </h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            <Figure value={s.records.stored} label="figures saved" href="/records" />
            <Figure value={s.records.verified} label="Verified" href="/records?tier=A" />
            <Figure value={s.records.declared} label="Declared" href="/records?tier=B" />
            {s.records.estimated > 0 && (
              <Figure value={s.records.estimated} label="Estimated" href="/records?tier=C" />
            )}
          </ul>
        </section>
      </div>

      <EmailNotices notices={notices} />
      <HomeTasks tasks={home?.tasks ?? []} unassigned={unassigned} now={now.toISOString()} />

      {home && home.domains.length > 0 && (
        <section aria-label="Saved, by kind of data" style={{ marginBottom: spacing[3] }}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Saved, by kind of data</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {home.domains.map(d => (
              <li key={d.domain} style={{ padding: '4px 0', fontSize: typography.sizes.sm }}>
                <Link href={`/records?domain=${d.domain}`} style={linkStyle}>
                  {d.label}
                </Link>{' '}
                <span style={{ color: colours.textSecondary, fontWeight: typography.weights.light }}>
                  {d.count} figure{d.count === 1 ? '' : 's'}
                  {d.latestPeriod
                    ? `, up to ${d.latestPeriod.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`
                    : ''}
                </span>
              </li>
            ))}
            {home.shares.length > 0 && (
              <li style={{ padding: '4px 0', fontSize: typography.sizes.sm }}>
                <Link href="/shares" style={linkStyle}>
                  {home.shares.length} share link{home.shares.length === 1 ? '' : 's'} open
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section aria-label="Latest documents">
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Latest documents</h2>
          <InboxList items={recent} />
          <p style={{ ...textStyles.caption, margin: `${spacing[2]} 0 0` }}>
            <Link href="/documents?documents=open" style={linkStyle}>
              Every document →
            </Link>
          </p>
        </section>
      )}
    </div>
  )
}
