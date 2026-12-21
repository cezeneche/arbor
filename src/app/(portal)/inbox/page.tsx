// Inbox (refocus 4H.1), and the one operational home (4H.5): what arrived, what
// is being read, what needs you, what failed and what is saved, each file
// followed in one place; your tasks and their deadlines; notices; the data
// saved, by area; and what is shared. Adding files is the one main action.
// Read-only here: every change happens where it belongs.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { InboxList, type InboxItem } from '@/components/InboxList'
import { journeyOf, type JourneyInput } from '@/lib/workspace/journey'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'
import { HomeTasks } from '@/components/HomeTasks'
import { EmailNotices } from '@/components/EmailNotices'
import { emailNoticesFor } from '@/lib/layer3/email-notices'
import { loadDashboard } from '@/lib/layer3/dashboard-data'
import { DocumentHistory } from '@/components/DocumentHistory'
import { parsePage } from '@/lib/pagination'
import { acceptedFormatsLine } from '@/lib/formats'
import { uploadAddress } from '@/lib/email/config'
import { parkedFor } from '@/lib/switches'

const SHOWN = 50

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  // What the old Uploads page took (refocus 4H.6): a chosen kind, and the history's page.
  const sp = await searchParams
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { uploadEmailToken: true, entityType: true },
  })
  // Null until INBOUND_EMAIL_DOMAIN is configured: never show an address that bounces.
  const uploadEmail = uploadAddress(entity?.uploadEmailToken)
  const isBuyer = entity?.entityType === 'BUYER'

  const documents = await prisma.document.findMany({
    where: { entityId },
    orderBy: { submittedAt: 'desc' },
    take: SHOWN,
    select: {
      id: true,
      fileName: true,
      status: true,
      submittedAt: true,
      extractionJobs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: { status: true, completedAt: true },
      },
    },
  })
  // When each saved document's records were written.
  const saved = await prisma.dataRecord.groupBy({
    by: ['documentId'],
    where: { entityId, documentId: { in: documents.filter(d => d.status === 'ACCEPTED').map(d => d.id) } },
    _min: { submittedAt: true },
  })
  const savedAt = new Map(saved.map(s => [s.documentId, s._min.submittedAt]))

  const items: InboxItem[] = documents.map(d => {
    const j = journeyOf({
      status: d.status as JourneyInput['status'],
      submittedAt: d.submittedAt,
      job: d.extractionJobs[0] ?? null,
      savedAt: savedAt.get(d.id) ?? null,
    })
    return {
      id: d.id,
      fileName: d.fileName,
      stage: j.stage,
      sentence: j.sentence,
      steps: j.steps.map(s => ({ label: s.label, at: s.at ? s.at.toISOString() : null })),
    }
  })
  // The dashboards' tasks, deadlines and saved-data summary (4H.5): nothing is lost.
  const now = new Date()
  const [home, notices] = await Promise.all([
    loadDashboard(entityId, user.id as string, now),
    emailNoticesFor(entityId),
  ])
  const unassigned = (home?.interventions ?? []).filter(t => !t.ownerId)
  const needsYou = items.filter(i => i.stage === 'needs_you' || i.stage === 'could_not_read').length
  const canAdd = user.role === 'ADMIN' || user.role === 'CONTRIBUTOR'

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[4] }}>
        <h1 style={textStyles.pageTitle}>Inbox</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Bring in your files. Arbor reads them, you check them, and they are saved.
        </p>
      </div>

      {/* Provenance guard: an ingested document becomes the uploader's own
          record. While data requests are switched on, a buyer is pointed to
          them for supplier data, so it keeps the supplier's name and label. */}
      {isBuyer && parkedFor('/supply-chain') === null && (
        <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[2]}` }}>
          Documents you add here are recorded as your organisation&apos;s own data. To obtain a
          supplier&apos;s data under their name, with its Verified or Declared label,{' '}
          <Link href="/supply-chain" style={{ color: colours.navy, textDecoration: 'none' }}>
            send a data request
          </Link>{' '}
          instead.
        </p>
      )}

      <div
        style={{
          backgroundColor: colours.surface,
          border: `1px solid ${colours.border}`,
          borderRadius: '8px',
          padding: spacing[4],
          marginBottom: spacing[1],
        }}
      >
        {canAdd ? (
          <UploadZone initialType={sp.type ?? ''} cbamOn={cbamSwitchedOn()} />
        ) : (
          <p style={{ ...textStyles.caption, margin: 0 }}>
            Your account can look but not add. The files your organisation added are below.
          </p>
        )}
      </div>
      <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[4]}` }}>
        Accepted: {acceptedFormatsLine()}. Up to 50 MB each. A spreadsheet or export is saved as Declared: it
        is your own record. Only your organisation, and those you give access to, can see your files.
        {uploadEmail && (
          <>
            {' '}
            Or email them as attachments to{' '}
            <code style={{ color: colours.textSecondary }}>{uploadEmail}</code>.
          </>
        )}
      </p>

      <EmailNotices notices={notices} />
      <HomeTasks tasks={home?.tasks ?? []} unassigned={unassigned} now={now.toISOString()} />

      {needsYou > 0 && (
        <p style={{ ...textStyles.sectionSubtitle, margin: `0 0 ${spacing[2]}` }}>
          {needsYou === 1 ? '1 file needs you.' : `${needsYou} files need you.`}{' '}
          <Link
            href="/review"
            style={{ color: colours.navy, fontWeight: typography.weights.medium, textDecoration: 'none' }}
          >
            Go to Review
          </Link>
        </p>
      )}
      <InboxList items={items} />

      {home && (home.domains.length > 0 || home.shares.length > 0) && (
        <section aria-label="Saved and shared" style={{ marginTop: spacing[4] }}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Saved and shared</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {home.domains.map(d => (
              <li key={d.domain} style={{ padding: '4px 0', fontSize: typography.sizes.sm }}>
                <Link
                  href={`/records?domain=${d.domain}`}
                  style={{
                    color: colours.navy,
                    textDecoration: 'none',
                    fontWeight: typography.weights.medium,
                  }}
                >
                  {d.label}
                </Link>{' '}
                <span style={{ color: colours.textSecondary, fontWeight: typography.weights.light }}>
                  {d.count} figure{d.count === 1 ? '' : 's'}
                  {d.latestPeriod
                    ? `, up to ${d.latestPeriod.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`
                    : ''}
                  {` · Verified ${d.verified}, Declared ${d.declared}, Estimated ${d.estimated}`}
                </span>
              </li>
            ))}
            {home.shares.length > 0 && (
              <li style={{ padding: '4px 0', fontSize: typography.sizes.sm }}>
                <Link
                  href="/shares"
                  style={{
                    color: colours.navy,
                    textDecoration: 'none',
                    fontWeight: typography.weights.medium,
                  }}
                >
                  {home.shares.length} share link{home.shares.length === 1 ? '' : 's'} open
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}
      {/* Every file, page by page: the history the Uploads page held (4H.6). */}
      <div style={{ marginTop: spacing[4] }}>
        <DocumentHistory
          entityId={entityId}
          page={parsePage(sp.page)}
          open={sp.documents === 'open' || parsePage(sp.page) > 1}
        />
      </div>
    </div>
  )
}
