'use client'

// Review for a spreadsheet or CSV file (refocus 4B.5–4B.7). The person
// confirms which column holds what, sees what will be saved and what will not
// (and why), and saves. One main action: Save. Rows are saved in the
// background in batches; this shows how far it has got.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { fieldLabel } from '@/lib/layer3/field-label'
import type { SheetSummary } from '@/lib/sheets/read-sheet'

interface Preview {
  toSave: number
  problems: { row: number; why: string }[]
  skipped: { row: number; role: 'total' | 'repeated'; why: string }[]
  sample: { row: number; values: { label: string; text: string; ref: string }[] }[]
}

interface Props {
  document: { id: string; fileName: string; status: string }
  sheets: SheetSummary[]
  /** The fields a column of this kind of document can be: from the server. */
  fields: string[]
  /** Rows already saved: a save under way, or finished. */
  savedRows: number
}

const label = (field: string) => (field === 'period' ? 'Period (one cell)' : fieldLabel(field))

export function SheetReview({ document, sheets, fields, savedRows }: Props) {
  const router = useRouter()
  const [sheetName, setSheetName] = useState(sheets[0]?.name ?? '')
  const sheet = sheets.find(s => s.name === sheetName) ?? sheets[0]
  const [mapping, setMapping] = useState<Record<number, string | null>>(() =>
    Object.fromEntries(sheet.suggestion.columns.map(c => [c.column, c.field])),
  )
  const [keepRepeats, setKeepRepeats] = useState<number[]>([])
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(savedRows > 0 && document.status !== 'ACCEPTED')
  const [saved, setSaved] = useState(savedRows)
  const done = document.status === 'ACCEPTED'

  // Another sheet starts from its own suggestion.
  function chooseSheet(name: string) {
    const next = sheets.find(s => s.name === name) ?? sheets[0]
    setSheetName(next.name)
    setMapping(Object.fromEntries(next.suggestion.columns.map(c => [c.column, c.field])))
    setKeepRepeats([])
  }

  const body = useCallback(
    () => ({
      sheet: sheet.name,
      mapping: sheet.columns.map(c => ({ column: c.index, field: mapping[c.index] ?? null })),
      keepRepeats,
    }),
    [sheet, mapping, keepRepeats],
  )

  // The preview follows every change of column or repeat.
  useEffect(() => {
    if (done) return
    let cancelled = false
    fetch(`/api/documents/${document.id}/sheet/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body()),
    })
      .then(async res => {
        const data = await res.json().catch(() => ({}))
        if (cancelled) return
        if (!res.ok) {
          setPreview(null)
          setError(data.error ?? 'These rows could not be checked.')
        } else {
          setError(null)
          setPreview(data)
        }
      })
      .catch(() => !cancelled && setError('These rows could not be checked. Check your connection.'))
    return () => {
      cancelled = true
    }
  }, [body, document.id, done])

  // While saving, check progress until the last batch is in.
  useEffect(() => {
    if (!saving || done) return
    const timer = setInterval(async () => {
      const res = await fetch(`/api/documents/${document.id}/sheet/save`)
      if (!res.ok) return
      const data = await res.json()
      setSaved(data.saved)
      if (data.done) {
        setSaving(false)
        router.refresh()
      }
    }, 2000)
    return () => clearInterval(timer)
  }, [saving, done, document.id, router])

  async function save() {
    setError(null)
    const res = await fetch(`/api/documents/${document.id}/sheet/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body()),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error ?? 'The rows could not be saved.')
    else setSaving(true)
  }

  if (done) {
    return (
      <p style={{ ...textStyles.rowTitle, margin: 0 }}>
        Saved. {saved.toLocaleString('en-GB')} rows from this file are in your records, marked Declared: they
        come from your own spreadsheet, not a supplier&apos;s document.
      </p>
    )
  }

  const notShown = preview ? preview.toSave - preview.sample.length : 0
  const cell = {
    padding: '6px 10px',
    borderBottom: `1px solid ${colours.border}`,
    textAlign: 'left' as const,
  }
  const small = {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.light,
    color: colours.textSecondary,
  }

  return (
    <div>
      <p style={textStyles.sectionSubtitle}>
        {document.fileName}
        {sheets.length > 1 && (
          <>
            {' · '}
            <select value={sheet.name} onChange={e => chooseSheet(e.target.value)} aria-label="Sheet">
              {sheets.map(s => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </>
        )}
      </p>

      {sheet.remembered && (
        <p style={{ ...small, margin: `${spacing[2]} 0 0` }}>
          The columns are set as you confirmed them for this layout before. Check them, then save.
        </p>
      )}

      {sheet.suggestion.question && (
        <p style={{ ...textStyles.rowTitle, margin: `${spacing[2]} 0 0` }}>{sheet.suggestion.question}</p>
      )}

      <p style={{ ...textStyles.sectionTitle, margin: `${spacing[3]} 0 ${spacing[1]}` }}>
        What each column holds
      </p>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: typography.sizes.sm }}>
        <tbody>
          {sheet.columns.map(c => (
            <tr key={c.index}>
              <td style={{ ...cell, fontWeight: typography.weights.medium }}>
                {c.letter} {c.header || '(no heading)'}
              </td>
              <td style={{ ...cell, ...small }}>{c.sample.join(' · ')}</td>
              <td style={cell}>
                <select
                  aria-label={`Column ${c.letter}`}
                  value={mapping[c.index] ?? ''}
                  onChange={e => setMapping(m => ({ ...m, [c.index]: e.target.value || null }))}
                >
                  <option value="">Not organised yet (kept as written)</option>
                  {fields.map(f => (
                    <option key={f} value={f}>
                      {label(f)}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {preview && (
        <>
          <p style={{ ...textStyles.sectionTitle, margin: `${spacing[3]} 0 ${spacing[1]}` }}>
            {preview.toSave.toLocaleString('en-GB')} rows will be saved
          </p>
          {preview.sample.map(r => (
            <p key={r.row} style={{ ...small, margin: `0 0 ${spacing[1]}` }}>
              Row {r.row}: {r.values.map(v => `${v.label} ${v.text}`).join(' · ')}
            </p>
          ))}
          {notShown > 0 && <p style={small}>and {notShown.toLocaleString('en-GB')} more.</p>}

          {(preview.skipped.length > 0 || preview.problems.length > 0) && (
            <>
              <p style={{ ...textStyles.sectionTitle, margin: `${spacing[3]} 0 ${spacing[1]}` }}>Not saved</p>
              {preview.skipped.map(s => (
                <p key={`s${s.row}`} style={{ ...small, margin: `0 0 ${spacing[1]}` }}>
                  Row {s.row}: {s.why}
                  {s.role === 'repeated' && (
                    <>
                      {' '}
                      <button
                        onClick={() => setKeepRepeats(k => [...k, s.row - 1])}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: colours.navy,
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        It is another one: save it
                      </button>
                    </>
                  )}
                </p>
              ))}
              {preview.problems.map(p => (
                <p key={`p${p.row}`} style={{ ...small, color: colours.amber, margin: `0 0 ${spacing[1]}` }}>
                  Row {p.row}: {p.why}
                </p>
              ))}
            </>
          )}
        </>
      )}

      {error && <p style={{ ...small, color: colours.red }}>{error}</p>}

      <div style={{ marginTop: spacing[3], display: 'flex', alignItems: 'center', gap: spacing[2] }}>
        <button
          onClick={save}
          disabled={saving || !preview || preview.toSave === 0}
          style={{
            padding: '12px 24px',
            backgroundColor: colours.navy,
            color: colours.surface,
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.medium,
            border: 'none',
            borderRadius: '4px',
            cursor: saving ? 'not-allowed' : 'pointer',
          }}
        >
          {saving ? 'Saving…' : `Save ${(preview?.toSave ?? 0).toLocaleString('en-GB')} rows`}
        </button>
        {saving && <span style={small}>{saved.toLocaleString('en-GB')} saved so far.</span>}
        {!saving && (
          <span style={small}>
            Saved as Declared: a spreadsheet is your own record, not a supplier&apos;s document.
          </span>
        )}
      </div>
    </div>
  )
}
