'use client'

// Read a document again with a newer reader (refocus 4E.10), from its review
// page, without a second upload. Offered only before saving, and only when the
// reading was made by an earlier reader. The earlier reading is kept.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'

export function ReadAgain({ documentId }: { documentId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function readAgain() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/documents/${documentId}/read-again`, { method: 'POST' })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'It could not be read again. Try again.')
      setBusy(false)
      return
    }
    router.refresh()
  }

  return (
    <div
      style={{
        border: `1px solid ${colours.border}`,
        borderLeft: `3px solid ${colours.navy}`,
        borderRadius: '6px',
        padding: spacing[3],
        marginBottom: spacing[3],
        backgroundColor: colours.surface,
      }}
    >
      <p style={{ ...textStyles.rowTitle, margin: `0 0 ${spacing[1]}` }}>
        arbor reads more than it did when this was uploaded.
      </p>
      <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[2]}` }}>
        Read it again to see what it finds now. The earlier reading is kept, and nothing is saved until you
        check it.
      </p>
      {error && (
        <p style={{ ...textStyles.caption, color: colours.red, margin: `0 0 ${spacing[1]}` }}>{error}</p>
      )}
      <button
        onClick={readAgain}
        disabled={busy}
        style={{
          padding: '8px 16px',
          backgroundColor: colours.navy,
          color: colours.surface,
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.medium,
          border: 'none',
          borderRadius: '4px',
          cursor: busy ? 'not-allowed' : 'pointer',
        }}
      >
        {busy ? 'Starting…' : 'Read it again'}
      </button>
    </div>
  )
}
