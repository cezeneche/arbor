// First use (refocus 4H.8): bring files, check, use. The upload is here, so a
// new organisation's first file goes in from the page it lands on after sign-up,
// and a single file opens straight into its check (UploadZone). The target is
// the first saved record within ten minutes of signing up (PRD §24).
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'

const STEPS = [
  {
    title: 'Bring your files',
    text: 'Bills, invoices, delivery notes, spreadsheets, scans or photos: as they are. Arbor reads them.',
  },
  {
    title: 'Check what was read',
    text: 'Each value is shown with where it came from. Correct anything that is wrong, then save.',
  },
  {
    title: 'Use it',
    text: 'Find any figure, supplier or line in Records. Download it or share it from Export.',
  },
]

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const role = getSessionUser(session).role
  const canAdd = role === 'ADMIN' || role === 'CONTRIBUTOR'
  const sp = await searchParams
  // Arrived from a customer's invitation: say who, plainly.
  const customerName = sp.from?.slice(0, 120) ?? null

  return (
    <div style={{ width: '100%', maxWidth: '960px' }}>
      <p
        style={{
          fontSize: typography.sizes.xs,
          fontWeight: typography.weights.medium,
          color: colours.textTertiary,
          letterSpacing: typography.tracking.wider,
          textTransform: 'uppercase',
          margin: 0,
        }}
      >
        Welcome to Arbor
      </p>
      <h1 style={{ ...textStyles.pageTitle, margin: `${spacing[1]} 0 ${spacing[1]}` }}>
        {customerName ? `${customerName} asked for your data` : 'Turn your documents into data you can use'}
      </h1>
      <p style={{ ...textStyles.sectionSubtitle, margin: `0 0 ${spacing[4]}` }}>
        Three steps. Most people save their first document in a few minutes.
      </p>

      <ol
        style={{
          listStyle: 'none',
          margin: `0 0 ${spacing[4]}`,
          padding: 0,
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: spacing[3],
        }}
      >
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            style={{
              backgroundColor: colours.surface,
              border: `1px solid ${colours.border}`,
              borderRadius: '8px',
              padding: spacing[3],
            }}
          >
            <p style={{ ...textStyles.rowTitle, margin: 0 }}>
              {i + 1}. {step.title}
            </p>
            <p style={{ ...textStyles.caption, margin: `${spacing[1]} 0 0` }}>{step.text}</p>
          </li>
        ))}
      </ol>

      {canAdd ? (
        <div
          style={{
            backgroundColor: colours.surface,
            border: `1px solid ${colours.border}`,
            borderRadius: '8px',
            padding: spacing[4],
          }}
        >
          <UploadZone cbamOn={cbamSwitchedOn()} />
        </div>
      ) : (
        <p style={textStyles.sectionSubtitle}>
          Your account can look but not add files. Ask an admin in your organisation to add one, then find it
          in{' '}
          <Link href="/documents" style={{ color: colours.navy, textDecoration: 'none' }}>
            Documents
          </Link>
          .
        </p>
      )}
      <p style={{ ...textStyles.caption, margin: `${spacing[2]} 0 0` }}>
        Or go to{' '}
        <Link href="/documents" style={{ color: colours.navy, textDecoration: 'none' }}>
          Documents
        </Link>{' '}
        and start there. No knowledge of emissions or reporting is needed.
      </p>
    </div>
  )
}
