'use client'

// Turn the new workspace preview on or off for this browser (refocus 4H, O7).
// Shown to operators only: the owner tries it before anyone else sees it.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'

export function WorkspacePreviewToggle({ on }: { on: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function toggle() {
    setBusy(true)
    setError(null)
    const res = await fetch('/api/workspace-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ on: !on }),
    })
    if (!res.ok) {
      setError('That did not work. Try again.')
      setBusy(false)
      return
    }
    // The menu is drawn by the layout: a full reload shows the other one.
    router.refresh()
    window.location.reload()
  }

  return (
    <div>
      <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[2]}` }}>
        The new menu (Inbox, Review, Data, Export, Settings) and its screens, for you only. Nobody else sees a
        change until it is approved.
      </p>
      {error && <p style={{ ...textStyles.caption, color: colours.red }}>{error}</p>}
      <button
        onClick={toggle}
        disabled={busy}
        style={{
          padding: '8px 16px',
          backgroundColor: on ? 'transparent' : colours.navy,
          color: on ? colours.textSecondary : colours.surface,
          border: on ? `1px solid ${colours.border}` : 'none',
          borderRadius: '4px',
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.medium,
          cursor: busy ? 'not-allowed' : 'pointer',
        }}
      >
        {on ? 'Go back to the current menu' : 'Try the new workspace'}
      </button>
    </div>
  )
}
