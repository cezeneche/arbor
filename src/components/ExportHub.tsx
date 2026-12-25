// The Export hub (refocus 4H.4, reshaped in 4H.11): downloading your data, and
// sharing it with a customer, each one click from the menu. Connecting your own
// systems (API keys, webhooks) lives in Settings. Server-renderable: links only.
import type { ReactNode } from 'react'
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
    title: 'Share with a customer',
    what: 'A fixed copy by link, or ongoing access for an organisation on arbor. You can revoke either at any time.',
    links: [
      { href: '/shares', label: 'Send a share link' },
      { href: '/access', label: 'Give or revoke access' },
    ],
  },
]

/** auditPackage: the pack for an auditor, shown in the download card (moved from Records, 4H.11). */
export function ExportHub({ auditPackage }: { auditPackage?: ReactNode } = {}) {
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
          {a.title === 'Download your data' && auditPackage && (
            <div style={{ marginTop: spacing[2] }}>{auditPackage}</div>
          )}
        </section>
      ))}
    </div>
  )
}
