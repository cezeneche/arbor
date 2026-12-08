import Link from 'next/link'
import { colours, typography, spacing } from '@/lib/design-system'

// Shown, at the same address, in place of a parked feature's pages
// (src/lib/switches.ts, refocus to-do 2.1). Plain words only: the feature is
// switched off and nothing in it was deleted.
export const metadata = { title: 'Switched off — Arbor', robots: { index: false } }

export default function SwitchedOff() {
  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: colours.background,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing[4],
      }}
    >
      <div style={{ maxWidth: '440px', textAlign: 'center' }}>
        <div
          style={{
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.medium,
            color: colours.navy,
            letterSpacing: typography.tracking.tight,
            marginBottom: spacing[3],
          }}
        >
          arbor
        </div>
        <h1
          style={{
            fontSize: typography.sizes.lg,
            fontWeight: typography.weights.medium,
            color: colours.textPrimary,
            letterSpacing: typography.tracking.tight,
            margin: `0 0 ${spacing[1]}`,
          }}
        >
          This part of Arbor is switched off
        </h1>
        <p
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.textSecondary,
            lineHeight: '1.6',
            margin: `0 0 ${spacing[3]}`,
          }}
        >
          Arbor now concentrates on reading your documents and organising what they contain. This feature is
          switched off for now. Nothing in it has been deleted.
        </p>
        <Link
          href="/dashboard"
          style={{
            display: 'inline-block',
            padding: '10px 20px',
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.medium,
            color: colours.surface,
            backgroundColor: colours.navy,
            borderRadius: '4px',
            textDecoration: 'none',
          }}
        >
          Back to home
        </Link>
      </div>
    </div>
  )
}
