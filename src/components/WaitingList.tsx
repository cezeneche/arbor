// What else waits for a person, in the review list on Documents (refocus 4H.2, 4H.10): documents with no
// figures to check, and questions only a person can answer. Server-renderable.
import Link from 'next/link'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'

export interface WaitingItem {
  documentId: string
  fileName: string
  reasons: string[]
}

/** title: null when the page gives the list its own heading (Records, 4H.11). */
export function WaitingList({
  items,
  title = 'Also waiting for you',
}: {
  items: WaitingItem[]
  title?: string | null
}) {
  if (items.length === 0) return null
  return (
    <section aria-label={title ?? 'To review'} style={{ marginBottom: spacing[4] }}>
      {title && <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[2]}` }}>{title}</h2>}
      <ul
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          border: `1px solid ${colours.border}`,
          borderRadius: '8px',
        }}
      >
        {items.map((item, i) => (
          <li
            key={item.documentId}
            aria-label={item.fileName}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: spacing[3],
              padding: `${spacing[2]} ${spacing[3]}`,
              borderTop: i === 0 ? 'none' : `1px solid ${colours.border}`,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p style={{ ...textStyles.rowTitle, margin: 0 }}>{item.fileName}</p>
              <p style={{ ...textStyles.caption, margin: '2px 0 0', color: colours.amber }}>
                {item.reasons.join(' · ')}
              </p>
            </div>
            <Link
              href={`/upload/${item.documentId}/review`}
              style={{
                flexShrink: 0,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                color: colours.navy,
                textDecoration: 'none',
              }}
            >
              Check →
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
