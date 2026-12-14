// Inbox (refocus 4H.1): what arrived, what is being read, what needs you, what
// failed and what is saved, each file followed in one place. Adding files is
// the one main action. Read-only here: every change happens where it belongs.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { InboxList, type InboxItem } from '@/components/InboxList'
import { journeyOf, type JourneyInput } from '@/lib/workspace/journey'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'

const SHOWN = 50

export default async function InboxPage() {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string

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

      {canAdd && (
        <div
          style={{
            backgroundColor: colours.surface,
            border: `1px solid ${colours.border}`,
            borderRadius: '8px',
            padding: spacing[4],
            marginBottom: spacing[4],
          }}
        >
          <UploadZone cbamOn={cbamSwitchedOn()} />
        </div>
      )}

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
      {documents.length === SHOWN && (
        <p style={{ ...textStyles.caption, marginTop: spacing[2] }}>
          The latest {SHOWN} files are shown. Older ones are in{' '}
          <Link href="/upload" style={{ color: colours.navy, textDecoration: 'none' }}>
            your document history
          </Link>
          .
        </p>
      )}
    </div>
  )
}
