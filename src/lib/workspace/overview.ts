// The first screen (refocus 4H.10, owner, 25 December 2026): documents and
// records at a glance, and one main button for what needs doing next. Pure; the
// page counts and passes the numbers.
import { DOCUMENTS_PAGE } from './workspace'

export interface DocumentCounts {
  /** Documents by status, as the database holds them. */
  byStatus: Partial<Record<string, number>>
  /** Waiting documents that are the same file as an earlier one. */
  sameFileWaiting: number
}

const n = (c: Partial<Record<string, number>>, ...statuses: string[]) =>
  statuses.reduce((sum, s) => sum + (c[s] ?? 0), 0)
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function overviewSummary(docs: DocumentCounts, tiers: { A: number; B: number; C: number }) {
  const c = docs.byStatus
  const documents = {
    added: Object.entries(c).reduce((sum, [s, v]) => sum + (s === 'WITHDRAWN' ? 0 : (v ?? 0)), 0),
    saved: n(c, 'ACCEPTED'),
    waiting: n(c, 'REVIEW_REQUIRED'),
    sameFile: docs.sameFileWaiting,
    reading: n(c, 'PENDING', 'EXTRACTING'),
    couldNotRead: n(c, 'REJECTED'),
  }
  const records = {
    stored: tiers.A + tiers.B + tiers.C,
    verified: tiers.A,
    declared: tiers.B,
    estimated: tiers.C,
  }
  const next =
    documents.waiting > 0
      ? {
          headline: `${plural(documents.waiting, 'document needs', 'documents need')} you`,
          action: { label: 'Check them', href: `${DOCUMENTS_PAGE}#review` },
        }
      : documents.added === 0
        ? {
            headline: 'Nothing added yet.',
            action: { label: 'Upload your first documents', href: DOCUMENTS_PAGE },
          }
        : {
            headline:
              documents.reading > 0
                ? `Nothing needs you. ${plural(documents.reading, 'document is', 'documents are')} being read.`
                : 'Nothing needs you.',
            action: { label: 'Upload documents', href: DOCUMENTS_PAGE },
          }
  return { documents, records, next }
}
