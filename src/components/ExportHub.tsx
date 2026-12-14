// The Export hub (refocus 4H.4): every way data leaves Arbor, each reachable in
// two steps from the menu. Server-renderable: links only.
import Link from 'next/link'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'

const ACTIONS: {
  title: string
  what: string
  links: { href: string; label: string; download?: boolean }[]
}[] = [
  {
    title: 'Download your data',
    what: 'Every saved figure with its trust label and source, and the facts around them.',
    links: [
      { href: '/api/records/export?format=csv', label: 'Figures (spreadsheet)', download: true },
      { href: '/api/records/export?what=facts', label: 'Facts (spreadsheet)', download: true },
      { href: '/api/records/export?format=json', label: 'Everything (JSON)', download: true },
    ],
  },
  {
    title: 'Share links',
    what: 'A frozen copy of chosen figures for someone outside Arbor, with a way to check it was not changed.',
    links: [{ href: '/shares', label: 'Make or revoke a share link' }],
  },
  {
    title: 'Who has access',
    what: 'The organisations you have given access to your data, and what they can see.',
    links: [{ href: '/access', label: 'See or revoke access' }],
  },
  {
    title: 'Connect your systems',
    what: 'Read your data from your own tools, and be told when a document is read or saved.',
    links: [
      { href: '/settings/api-keys', label: 'API keys' },
      { href: '/settings/webhooks', label: 'Webhooks' },
    ],
  },
]

export function ExportHub() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: spacing[3] }}>
      {ACTIONS.map(a => (
        <section
          key={a.title}
          aria-label={a.title}
          style={{
            backgroundColor: colours.surface,
            border: `1px solid ${colours.border}`,
            borderRadius: '8px',
            padding: spacing[3],
          }}
        >
          <h2 style={{ ...textStyles.sectionTitle, margin: 0 }}>{a.title}</h2>
          <p style={{ ...textStyles.caption, margin: `${spacing[1]} 0 ${spacing[2]}` }}>{a.what}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[2] }}>
            {a.links.map(l =>
              l.download ? (
                <a
                  key={l.href}
                  href={l.href}
                  style={{
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.medium,
                    color: colours.navy,
                    textDecoration: 'none',
                  }}
                >
                  {l.label}
                </a>
              ) : (
                <Link
                  key={l.href}
                  href={l.href}
                  style={{
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.medium,
                    color: colours.navy,
                    textDecoration: 'none',
                  }}
                >
                  {l.label}
                </Link>
              ),
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
