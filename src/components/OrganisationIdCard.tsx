'use client'

// The organisation's Arbor ID, shown so a buyer can give it to a supplier who
// wants to share records with them (the supplier's sharing form asks for it).

import { useState } from 'react'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'

export function OrganisationIdCard({ entityId }: { entityId: string }) {
  const [message, setMessage] = useState<string | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(entityId)
      setMessage('Copied.')
    } catch {
      setMessage('Your browser would not copy it. Select it and copy it instead.')
    }
  }

  return (
    <div style={{ marginTop: spacing[3], paddingTop: spacing[3], borderTop: `1px solid ${colours.border}` }}>
      <p style={textStyles.rowTitle}>Your Arbor ID</p>
      <p style={{ ...textStyles.caption, margin: `2px 0 ${spacing[1]}` }}>
        A supplier needs this to share records with you.
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing[2] }}>
        <code
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.textPrimary,
            backgroundColor: colours.background,
            border: `1px solid ${colours.border}`,
            borderRadius: '4px',
            padding: `4px ${spacing[1]}`,
            userSelect: 'all',
          }}
        >
          {entityId}
        </code>
        <button
          type="button"
          onClick={copy}
          style={{
            padding: '6px 14px',
            fontSize: typography.sizes.xs,
            fontWeight: typography.weights.medium,
            color: colours.navy,
            backgroundColor: colours.surface,
            border: `1px solid ${colours.border}`,
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          Copy
        </button>
        <span role="status" style={{ ...textStyles.caption, color: colours.textSecondary }}>
          {message}
        </span>
      </div>
    </div>
  )
}
