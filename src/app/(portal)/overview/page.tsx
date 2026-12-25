// Overview (refocus 4H.10, reworked in 4H.11; owner, 25 December 2026): the
// first screen. What needs urgent attention first, each with its own button;
// then the totals; then a few measured numbers that save the business time,
// cost or effort. Nothing here is estimated, and nothing changes here.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { loadOverview } from '@/lib/layer3/overview-data'

const card = {
  backgroundColor: colours.surface,
  border: `1px solid ${colours.border}`,
  borderRadius: '8px',
  padding: spacing[3],
}
const buttonStyle = {
  padding: '6px 14px',
  fontSize: typography.sizes.sm,
  fontWeight: typography.weights.medium,
  color: colours.navy,
  border: `1px solid ${colours.border}`,
  borderRadius: '4px',
  textDecoration: 'none',
  whiteSpace: 'nowrap' as const,
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p
        style={{
          margin: 0,
          fontSize: typography.sizes.lg,
          fontWeight: typography.weights.medium,
          color: colours.textPrimary,
        }}
      >
        {value}
      </p>
      <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>{label}</p>
    </div>
  )
}

export default async function OverviewPage() {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const now = new Date()

  const { attention, totals, recent } = await loadOverview(entityId, user.id as string, now)

  return (
    <div style={{ width: '100%', maxWidth: '880px' }}>
      <h1 style={{ ...textStyles.pageTitle, marginBottom: spacing[3] }}>Overview</h1>

      <section aria-label="Needs attention" style={{ ...card, marginBottom: spacing[3] }}>
        <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Needs attention</h2>
        {attention.length === 0 ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: spacing[2],
            }}
          >
            <p style={{ ...textStyles.sectionSubtitle, margin: 0 }}>Nothing needs attention.</p>
            <Link href="/uploads" style={buttonStyle}>
              Upload documents →
            </Link>
          </div>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {attention.map((a, i) => (
              <li
                key={a.text}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: spacing[2],
                  padding: `${spacing[1]} 0`,
                  borderTop: i === 0 ? 'none' : `1px solid ${colours.border}`,
                }}
              >
                <span
                  style={{
                    fontSize: typography.sizes.base,
                    fontWeight: a.urgent ? typography.weights.medium : typography.weights.light,
                    color: a.urgent ? colours.red : colours.textPrimary,
                  }}
                >
                  {a.text}
                </span>
                <Link href={a.action.href} style={buttonStyle}>
                  {a.action.label} →
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-label="Stored"
        style={{ ...card, display: 'flex', gap: spacing[6], marginBottom: spacing[3] }}
      >
        <Link href="/uploads?documents=open" style={{ textDecoration: 'none' }}>
          <Stat value={totals.documentsStored.toLocaleString('en-GB')} label="documents stored" />
        </Link>
        <Link href="/records" style={{ textDecoration: 'none' }}>
          <Stat value={totals.figuresSaved.toLocaleString('en-GB')} label="figures saved" />
        </Link>
      </section>

      <section aria-label="Last 30 days" style={card}>
        <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Last 30 days</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: spacing[3] }}>
          <Stat value={recent.documentsSaved.toLocaleString('en-GB')} label="documents saved" />
          <Stat value={recent.valuesRead.toLocaleString('en-GB')} label="values read for you, not typed" />
          <Stat value={recent.uploadToSaved ?? '–'} label="upload to saved (the middle time)" />
          <Stat value={recent.oldestWaiting ?? 'None'} label="oldest document waiting" />
        </div>
      </section>
    </div>
  )
}
