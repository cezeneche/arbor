// Overview (refocus 4H.10, reworked in 4H.11; owner, 25 December 2026): the
// first screen. What needs urgent attention first, each with its own button;
// then the totals; then a few measured numbers that save the business time,
// cost or effort. Nothing here is estimated, and nothing changes here.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { loadOverview } from '@/lib/layer3/overview-data'
import { InboxList } from '@/components/InboxList'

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

  const { attention, totals, recent, found, comparison, trust, coverage, sharing, latest } =
    await loadOverview(entityId, user.id as string, now)

  return (
    <div style={{ width: '100%' }}>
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
        style={{
          ...card,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: spacing[3],
          marginBottom: spacing[3],
        }}
      >
        <Link href="/uploads?documents=open" style={{ textDecoration: 'none' }}>
          <Stat value={totals.documentsStored.toLocaleString('en-GB')} label="documents stored" />
        </Link>
        <Link href="/records" style={{ textDecoration: 'none' }}>
          <Stat value={totals.figuresSaved.toLocaleString('en-GB')} label="figures saved" />
        </Link>
        <Stat value={found.suppliers.toLocaleString('en-GB')} label="suppliers found" />
        <Stat value={found.products.toLocaleString('en-GB')} label="products found" />
      </section>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr',
          gap: spacing[3],
          marginBottom: spacing[3],
        }}
      >
        <section aria-label="Last 30 days" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>
            Last 30 days <span style={textStyles.caption}>beside the 30 days before</span>
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: spacing[3] }}>
            <Stat
              value={comparison.documentsSaved.now.toLocaleString('en-GB')}
              label={`documents saved (${comparison.documentsSaved.change})`}
            />
            <Stat
              value={comparison.valuesRead.now.toLocaleString('en-GB')}
              label={`values read for you, not typed (${comparison.valuesRead.change})`}
            />
            <Stat
              value={comparison.uploadToSaved.now ?? '–'}
              label={`upload to saved, the middle time${comparison.uploadToSaved.before ? ` (was ${comparison.uploadToSaved.before})` : ''}`}
            />
            <Stat value={recent.oldestWaiting ?? 'None'} label="oldest document waiting" />
          </div>
        </section>
        <section aria-label="Trust" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>How well backed</h2>
          {trust.length === 0 ? (
            <p style={textStyles.caption}>Nothing saved yet.</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {trust.map(t => (
                <li
                  key={t.tier}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '4px 0',
                    fontSize: typography.sizes.base,
                  }}
                >
                  <Link
                    href={`/records?tier=${t.tier}`}
                    style={{ color: colours.navy, textDecoration: 'none' }}
                  >
                    {t.label}
                  </Link>
                  <span style={{ fontWeight: typography.weights.medium, color: colours.textPrimary }}>
                    {t.share}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr',
          gap: spacing[3],
          marginBottom: spacing[3],
        }}
      >
        <section aria-label="What your data covers" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>What your data covers</h2>
          {coverage.length === 0 ? (
            <p style={textStyles.caption}>Nothing saved yet. Upload a document to start.</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {coverage.map((c, i) => (
                  <tr key={c.domain} style={{ borderTop: i === 0 ? 'none' : `1px solid ${colours.border}` }}>
                    <td style={{ padding: '6px 0' }}>
                      <Link
                        href={`/records?domain=${c.domain}`}
                        style={{
                          color: colours.navy,
                          textDecoration: 'none',
                          fontSize: typography.sizes.base,
                        }}
                      >
                        {c.label}
                      </Link>
                    </td>
                    <td style={{ padding: '6px 0', ...textStyles.caption }}>
                      {c.upTo
                        ? `up to ${new Date(c.upTo).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`
                        : ''}
                    </td>
                    <td style={{ padding: '6px 0', textAlign: 'right', fontSize: typography.sizes.base }}>
                      {c.figures.toLocaleString('en-GB')} figure{c.figures === 1 ? '' : 's'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section aria-label="Shared" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Shared</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: typography.sizes.base }}>
            <li style={{ padding: '4px 0' }}>
              <Link href="/shares" style={{ color: colours.navy, textDecoration: 'none' }}>
                {sharing.links} share link{sharing.links === 1 ? '' : 's'} open
              </Link>
            </li>
            <li style={{ padding: '4px 0' }}>
              <Link href="/access" style={{ color: colours.navy, textDecoration: 'none' }}>
                {sharing.organisations} organisation{sharing.organisations === 1 ? ' has' : 's have'} access
              </Link>
            </li>
          </ul>
        </section>
      </div>

      {latest.length > 0 && (
        <section aria-label="Latest documents" style={card}>
          <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>Latest documents</h2>
          <InboxList items={latest} />
          <p style={{ ...textStyles.caption, margin: `${spacing[2]} 0 0` }}>
            <Link href="/uploads?documents=open" style={{ color: colours.navy, textDecoration: 'none' }}>
              Every document →
            </Link>
          </p>
        </section>
      )}
    </div>
  )
}
