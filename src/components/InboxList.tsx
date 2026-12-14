// The Inbox list (refocus 4H.1): each file followed from arrival to saved, with
// the one thing to do next. Server-renderable: no state.
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import type { JourneyStage } from '@/lib/workspace/journey'

export interface InboxItem {
  id: string
  fileName: string
  stage: JourneyStage
  sentence: string
  /** ISO date-times, or null for a step not reached. */
  steps: { label: string; at: string | null }[]
}

const NEXT: Partial<Record<JourneyStage, string>> = {
  needs_you: 'Check it',
  could_not_read: 'Type it in',
  saved: 'See what was saved',
}

const COLOUR: Record<JourneyStage, string> = {
  arrived: colours.textTertiary,
  reading: colours.navy,
  needs_you: colours.amber,
  could_not_read: colours.red,
  saved: colours.green,
  removed: colours.textTertiary,
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  })

export function InboxList({ items }: { items: InboxItem[] }) {
  if (items.length === 0) {
    return (
      <p style={textStyles.sectionSubtitle}>
        Nothing has arrived yet. Add a bill, an invoice, a spreadsheet or a photo above, and follow it here
        until it is saved.
      </p>
    )
  }
  return (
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
          key={item.id}
          aria-label={item.fileName}
          style={{
            padding: `${spacing[2]} ${spacing[3]}`,
            borderTop: i === 0 ? 'none' : `1px solid ${colours.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            gap: spacing[3],
            alignItems: 'center',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <p
              style={{
                ...textStyles.rowTitle,
                margin: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.fileName}
            </p>
            <p
              style={{
                margin: '2px 0 0',
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                color: COLOUR[item.stage],
              }}
            >
              {item.sentence}
            </p>
            <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>
              {item.steps.map(s => `${s.label}: ${s.at ? when(s.at) : 'not yet'}`).join(' · ')}
            </p>
          </div>
          {NEXT[item.stage] && (
            <a
              href={`/upload/${item.id}/review`}
              style={{
                flexShrink: 0,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                color: colours.navy,
                textDecoration: 'none',
              }}
            >
              {NEXT[item.stage]}
            </a>
          )}
        </li>
      ))}
    </ul>
  )
}
