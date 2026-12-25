'use client'

// A file that seems to hold several documents (refocus 4E.11). Saved as one,
// two bills would become one, so a person says which it is: one document, or
// remove it and upload each on its own. Before saving only.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import type { FilePart } from '@/lib/extraction/several-documents'

const pagesOf = (p: FilePart) => (p.from === p.to ? `page ${p.from}` : `pages ${p.from}–${p.to}`)

function listParts(parts: FilePart[]): string {
  const named = parts.map(pagesOf)
  if (named.length <= 2) return named.join(' and ')
  return `${named.slice(0, -1).join(', ')}, and ${named.at(-1)}`
}

export function SeveralDocuments({ documentId, parts }: { documentId: string; parts: FilePart[] }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function act(url: string, method: 'POST' | 'DELETE', then: () => void) {
    setBusy(true)
    setError(null)
    const res = await fetch(url, { method })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setError(data.error ?? 'That did not work. Try again.')
      setBusy(false)
      return
    }
    then()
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
      <p style={{ ...textStyles.rowTitle, margin: `0 0 ${spacing[1]}` }}>
        This file seems to hold {parts.length} documents: {listParts(parts)}.
      </p>
      <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[2]}` }}>
        Saved as one, their figures would become one. If they are separate, remove this file and upload each
        one on its own.
      </p>
      {error && (
        <p style={{ ...textStyles.caption, color: colours.red, margin: `0 0 ${spacing[1]}` }}>{error}</p>
      )}
      <div style={{ display: 'flex', gap: spacing[1], flexWrap: 'wrap' }}>
        <button
          disabled={busy}
          style={button(true)}
          onClick={() => act(`/api/documents/${documentId}`, 'DELETE', () => router.push('/documents'))}
        >
          Remove this file
        </button>
        <button
          disabled={busy}
          style={button(false)}
          onClick={() => act(`/api/documents/${documentId}/one-document`, 'POST', () => router.refresh())}
        >
          It is one document
        </button>
      </div>
    </div>
  )
}
