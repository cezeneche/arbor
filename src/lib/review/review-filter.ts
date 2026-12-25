// The dropdown above the review list on Documents (refocus 4H.10, owner,
// 25 December 2026): show everything waiting, one kind of problem (duplicates
// among them), or one kind of document. Pure; the page passes what is waiting.
import { documentKindName } from '@/lib/document-kinds'

/** Said of a document whose figures overlap ones already saved (same field, overlapping period). */
export const MAY_REPEAT = 'May repeat a figure already saved'

export interface ReviewEntry {
  documentId: string
  documentType: string
  fileName?: string
  /** Why it waits, in the words of src/lib/review/waiting.ts. */
  reasons: string[]
}

const PROBLEMS: { value: string; label: string; reasons: string[] }[] = [
  { value: 'duplicates', label: 'Duplicates', reasons: ['Same file as an earlier one', MAY_REPEAT] },
  { value: 'figures', label: 'Figures to check', reasons: ['Figures to check', 'Facts to check'] },
  { value: 'unreadable', label: 'Could not be read', reasons: ['Could not be read: type it in'] },
  { value: 'columns', label: 'Columns to match', reasons: ['Columns to match'] },
  { value: 'kind', label: 'Is it the kind you chose?', reasons: ['Is it the kind you chose?'] },
  { value: 'several', label: 'May hold several documents', reasons: ['May hold several documents'] },
]
const SAVED = { value: 'saved', label: 'Saved figures with a problem' }

export type Show = string

/** A choice from the address bar; anything unknown is everything. */
export function parseShow(value: string | undefined): Show {
  if (!value) return 'all'
  if (value === SAVED.value || PROBLEMS.some(p => p.value === value)) return value
  if (/^kind:[A-Z_]+$/.test(value)) return value
  return 'all'
}

export function showsDocument(show: Show, e: ReviewEntry): boolean {
  if (show === 'all') return true
  if (show === SAVED.value) return false
  if (show.startsWith('kind:')) return e.documentType === show.slice(5)
  const problem = PROBLEMS.find(p => p.value === show)
  return Boolean(problem && e.reasons.some(r => problem.reasons.includes(r)))
}

export function showsSavedFigures(show: Show): boolean {
  return show === 'all' || show === SAVED.value
}

export interface ReviewOption {
  value: string
  label: string
  group?: 'Problem' | 'Kind of document'
}

/** Everything, then each problem present, then each kind present, each with its count. */
export function reviewOptions(entries: ReviewEntry[], savedFigures: number): ReviewOption[] {
  const out: ReviewOption[] = [
    { value: 'all', label: `Everything waiting (${entries.length + savedFigures})` },
  ]
  for (const p of PROBLEMS) {
    const n = entries.filter(e => showsDocument(p.value, e)).length
    if (n > 0) out.push({ group: 'Problem', value: p.value, label: `${p.label} (${n})` })
  }
  if (savedFigures > 0)
    out.push({ group: 'Problem', value: SAVED.value, label: `${SAVED.label} (${savedFigures})` })
  const kinds = new Map<string, number>()
  for (const e of entries) kinds.set(e.documentType, (kinds.get(e.documentType) ?? 0) + 1)
  for (const [kind, n] of [...kinds].sort((a, b) =>
    documentKindName(a[0]).localeCompare(documentKindName(b[0])),
  ))
    out.push({ group: 'Kind of document', value: `kind:${kind}`, label: `${documentKindName(kind)} (${n})` })
  return out
}
