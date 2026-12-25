// Arbor staff's own pages (refocus 4H.10, owner, 25 December 2026): off the
// menu, reached from Settings. Customers never see this block.
import Link from 'next/link'
import { colours, spacing, textStyles } from '@/lib/design-system'

const PAGES = [
  { href: '/admin/enquiries', label: 'Enquiries', desc: 'Pilot access requests from the public site.' },
  {
    href: '/admin/matches',
    label: 'Matches',
    desc: 'Supplier names waiting to be matched across organisations.',
  },
]

export function StaffPages({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  if (!isPlatformAdmin) return null
  return (
    // A white box with a border, like every other section in Settings.
    <section
      aria-label="For arbor staff"
      style={{
        backgroundColor: colours.surface,
        border: `1px solid ${colours.border}`,
        borderRadius: '8px',
        padding: spacing[3],
      }}
    >
      <p style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>For arbor staff</p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {PAGES.map(p => (
          <li key={p.href} style={{ padding: '4px 0' }}>
            <Link
              href={p.href}
              style={{ ...textStyles.rowTitle, color: colours.navy, textDecoration: 'none' }}
            >
              {p.label}
            </Link>
            <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>{p.desc}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
