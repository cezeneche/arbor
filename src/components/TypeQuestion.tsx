'use client'

// The one question when a document reads as another kind than the person chose
// (refocus 4E.6), and the way to act on it (4E.7): read it again as the kind it
// is. Before saving only.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { NAMES, typeName } from '@/lib/extraction/document-type'

export function TypeQuestion({
  documentId,
  chosen,
  question,
  suggested,
}: {
  documentId: string
  chosen: string
  question: string
  suggested: string | null
}) {
  const router = useRouter()
  const [dismissed, setDismissed] = useState(false)
  const [other, setOther] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (dismissed) return null

  async function readAs(documentType: string) {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/documents/${documentId}/type`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentType }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error ?? 'It could not be read again. Try again.')
      setBusy(false)
      return
    }
    router.refresh()
  }

  const button = (primary: boolean) => ({
    padding: '8px 16px',
    backgroundColor: primary ? colours.navy : 'transparent',
    color: primary ? colours.surface : colours.textSecondary,
    fontSize: typography.sizes.sm,
    fontWeight: primary ? typography.weights.medium : typography.weights.light,
    border: primary ? 'none' : `1px solid ${colours.border}`,
    borderRadius: '4px',
    cursor: busy ? 'not-allowed' : 'pointer',
  })

  return (
    <div
      style={{
        border: `1px solid ${colours.border}`,
        borderLeft: `3px solid ${colours.amber}`,
        borderRadius: '6px',
        padding: spacing[3],
        marginBottom: spacing[3],
        backgroundColor: colours.amberBg,
      }}
    >
      <p style={{ ...textStyles.rowTitle, margin: `0 0 ${spacing[2]}` }}>{question}</p>
      {error && (
        <p style={{ ...textStyles.caption, color: colours.red, margin: `0 0 ${spacing[1]}` }}>{error}</p>
      )}
      <div style={{ display: 'flex', gap: spacing[1], flexWrap: 'wrap', alignItems: 'center' }}>
        {suggested ? (
          <button onClick={() => readAs(suggested)} disabled={busy} style={button(true)}>
            It is {typeName(suggested)}: read it again
          </button>
        ) : (
          <>
            <select
              aria-label="What kind of document it is"
              value={other}
              onChange={e => setOther(e.target.value)}
              style={{
                padding: '7px 8px',
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.light,
              }}
            >
              <option value="">What is it?</option>
              {Object.keys(NAMES)
                .filter(t => t !== chosen)
                .map(t => (
                  <option key={t} value={t}>
                    {NAMES[t]}
                  </option>
                ))}
            </select>
            <button onClick={() => other && readAs(other)} disabled={busy || !other} style={button(true)}>
              Read it again as that
            </button>
          </>
        )}
        <button onClick={() => setDismissed(true)} disabled={busy} style={button(false)}>
          It is {typeName(chosen)}
        </button>
      </div>
    </div>
  )
}
