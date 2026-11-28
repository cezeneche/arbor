'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, spacing, textStyles } from '@/lib/design-system'

const POLL_INTERVAL_MS = 3000
const SLOW_POLL_INTERVAL_MS = 15000

/**
 * How long a reading may honestly take before we say it is slow. Extraction
 * calls are allowed 240 s (worstCaseMs('extraction') in src/lib/ai/anthropic-client.ts,
 * which this client component cannot import), plus queueing. Past this the page
 * says so, and keeps checking: only a document the server marks FAILED failed.
 */
export const EXPECTED_READ_MS = 300_000

type Phase = 'reading' | 'slow' | 'failed'

export function ExtractionPoller({ documentId }: { documentId: string }) {
  const router = useRouter()
  const [phase, setPhase] = useState<Phase>('reading')

  useEffect(() => {
    const startedAt = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    async function check() {
      try {
        const res = await fetch(`/api/documents/${documentId}`, { cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          if (data.status === 'FAILED') {
            stopped = true
            setPhase('failed')
            return
          }
          if (data.status !== 'EXTRACTING' && data.status !== 'PENDING') {
            stopped = true
            router.refresh()
            return
          }
        }
      } catch {
        // A dropped connection says nothing about the document. Keep checking.
      }
      if (stopped) return
      const slow = Date.now() - startedAt > EXPECTED_READ_MS
      if (slow) setPhase('slow')
      timer = setTimeout(check, slow ? SLOW_POLL_INTERVAL_MS : POLL_INTERVAL_MS)
    }

    timer = setTimeout(check, POLL_INTERVAL_MS)
    return () => {
      stopped = true
      if (timer) clearTimeout(timer)
    }
  }, [documentId, router])

  const box = {
    backgroundColor: colours.surface,
    border: `1px solid ${colours.border}`,
    borderRadius: '8px',
    padding: spacing[6],
    textAlign: 'center' as const,
  }

  if (phase === 'failed') {
    return (
      <div style={box}>
        <p style={textStyles.sectionTitle}>This document could not be read</p>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Arbor could not find the figures in it. Check it is a clear PDF or photo of the whole page, then
          upload it again.
        </p>
      </div>
    )
  }

  return (
    <div style={box}>
      <div
        style={{
          width: '32px',
          height: '32px',
          border: `3px solid ${colours.border}`,
          borderTopColor: colours.navy,
          borderRadius: '50%',
          margin: `0 auto ${spacing[3]}`,
          animation: 'spin 0.8s linear infinite',
        }}
      />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <p style={textStyles.sectionTitle}>Reading your document…</p>
      <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
        {phase === 'slow'
          ? 'This is taking longer than usual. You can leave this page: the document will be in your list when it is ready, and nothing needs uploading again.'
          : 'This usually takes under a minute. Long or scanned documents can take a few minutes.'}
      </p>
    </div>
  )
}
