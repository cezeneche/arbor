// Why a document is waiting for a person (refocus 4H.2). Pure.
//
// Review is everything waiting for a person. The queue of figures to check
// leaves out documents with no figures, which were then on no screen at all:
// a spreadsheet whose columns need matching, a certificate whose facts need
// checking, a file that could not be read, a question about a repeated file,
// several documents in one file, or the kind of document.
import { severalUnanswered } from '@/lib/extraction/several-documents'
import { tableKindOf } from '@/lib/sheets/read-sheet'

export interface WaitingDocument {
  fileType: string
  repeatOf: string | null
  job: { status: string; rawOutput: unknown } | null
  /** It has figures in the queue of figures to check. */
  hasFiguresToCheck: boolean
}

export function whyWaiting(d: WaitingDocument): string[] {
  if (!d.job || d.job.status === 'FAILED') return ['Could not be read: type it in']
  const raw = (d.job.rawOutput ?? {}) as { sheets?: unknown; typeCheck?: { question?: string } | null }
  if (raw.sheets !== undefined || tableKindOf(d.fileType)) return ['Columns to match']
  const reasons: string[] = []
  if (d.repeatOf) reasons.push('Same file as an earlier one')
  if (severalUnanswered(d.job.rawOutput)) reasons.push('May hold several documents')
  if (raw.typeCheck?.question) reasons.push('Is it the kind you chose?')
  reasons.push(d.hasFiguresToCheck ? 'Figures to check' : 'Facts to check')
  return reasons
}
