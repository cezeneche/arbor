'use client'

// What an email brought to the upload address and arbor did not take in
// (refocus 4E.12), named with the reason, until someone puts it away. The
// sender is shown as the email gave it; nothing is ever sent back to it.

import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'

export interface EmailNotice {
  id: string
  createdAt: string
  fromEmail: string | null
  subject: string | null
  accepted: number
  leftOut: { name: string; reason: string }[]
}

const onDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

export function EmailNotices({ notices }: { notices: EmailNotice[] }) {
  const router = useRouter()
  if (notices.length === 0) return null

  async function done(id: string) {
    await fetch(`/api/notifications/${id}/read`, { method: 'POST' })
    router.refresh()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[2], marginBottom: spacing[3] }}>
      {notices.map(n => (
        <div
          key={n.id}
          style={{
            border: `1px solid ${colours.border}`,
            borderLeft: `3px solid ${colours.amber}`,
            borderRadius: '6px',
            padding: spacing[3],
            backgroundColor: colours.amberBg,
          }}
        >
          <p style={{ ...textStyles.rowTitle, margin: `0 0 ${spacing[1]}` }}>
            An email{n.fromEmail ? ` from ${n.fromEmail}` : ''} on {onDay(n.createdAt)}
            {n.subject ? ` (“${n.subject}”)` : ''}:{' '}
            {n.leftOut.length === 1 ? 'one thing was' : `${n.leftOut.length} things were`} not taken in.
            {n.accepted > 0
              ? ` ${n.accepted} other file${n.accepted === 1 ? ' is' : 's are'} being read.`
              : ''}
          </p>
          <ul style={{ margin: `0 0 ${spacing[2]}`, paddingLeft: spacing[3] }}>
            {n.leftOut.map((l, i) => (
              <li key={i} style={{ ...textStyles.caption }}>
                <span style={{ fontWeight: typography.weights.medium, color: colours.textPrimary }}>
                  {l.name}
                </span>
                {': '}
                {l.reason}
              </li>
            ))}
          </ul>
          <button
            onClick={() => done(n.id)}
            style={{
              padding: '6px 14px',
              backgroundColor: 'transparent',
              color: colours.textSecondary,
              fontSize: typography.sizes.sm,
              fontWeight: typography.weights.light,
              border: `1px solid ${colours.border}`,
              borderRadius: '4px',
              cursor: 'pointer',
            }}
          >
            Done
          </button>
        </div>
      ))}
    </div>
  )
}
