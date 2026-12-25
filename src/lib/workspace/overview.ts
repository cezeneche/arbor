// The Overview (refocus 4H.10, reworked in 4H.11; owner, 25 December 2026):
// what needs urgent attention first, each with its own button; then the totals;
// then a few numbers that save the business time, cost or effort. Every number
// is measured from what is stored, never estimated. Pure; the page counts.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export interface AttentionInput {
  /** Tasks past their deadline, earliest first. */
  overdue: { title: string; deadline: string; href: string }[]
  waiting: number
  duplicates: number
  couldNotRead: number
  savedWithProblem: number
  emailsNotTaken: number
}

export interface AttentionItem {
  /** Urgent: late, or blocking data from being saved or trusted. */
  urgent: boolean
  text: string
  action: { label: string; href: string }
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function attentionItems(a: AttentionInput): AttentionItem[] {
  const items: AttentionItem[] = a.overdue.map(t => ({
    urgent: true,
    text: `Overdue since ${day(t.deadline)}: ${t.title}`,
    action: { label: 'Open', href: t.href },
  }))
  if (a.couldNotRead > 0)
    items.push({
      urgent: true,
      text: `${plural(a.couldNotRead, 'document', 'documents')} could not be read`,
      action: { label: 'See them', href: '/uploads?documents=open' },
    })
  if (a.savedWithProblem > 0)
    items.push({
      urgent: true,
      text: `${plural(a.savedWithProblem, 'saved figure has', 'saved figures have')} a problem`,
      action: {
        label: a.savedWithProblem === 1 ? 'Settle it' : 'Settle them',
        href: '/records?show=saved#review',
      },
    })
  if (a.duplicates > 0)
    items.push({
      urgent: false,
      text: `${plural(a.duplicates, 'document', 'documents')} may be ${a.duplicates === 1 ? 'a duplicate' : 'duplicates'}`,
      action: { label: 'Check', href: '/records?show=duplicates#review' },
    })
  if (a.waiting > 0)
    items.push({
      urgent: false,
      text: `${plural(a.waiting, 'document', 'documents')} waiting to be checked`,
      action: { label: a.waiting === 1 ? 'Check it' : 'Check them', href: '/records#review' },
    })
  if (a.emailsNotTaken > 0)
    items.push({
      urgent: false,
      text: `${plural(a.emailsNotTaken, 'emailed file was', 'emailed files were')} not taken in`,
      action: { label: 'See why', href: '/uploads#notices' },
    })
  return items
}

/** Documents stored (any not removed) and figures saved. */
export function overviewTotals(byStatus: Partial<Record<string, number>>, figuresSaved: number) {
  const documentsStored = Object.entries(byStatus).reduce(
    (sum, [status, n]) => sum + (status === 'WITHDRAWN' ? 0 : (n ?? 0)),
    0,
  )
  return { documentsStored, figuresSaved }
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** A span as a person says it: hours under a day, otherwise days. */
function span(ms: number): string {
  if (ms < DAY) return plural(Math.max(1, Math.round(ms / HOUR)), 'hour', 'hours')
  return plural(Math.round(ms / DAY), 'day', 'days')
}

export interface ThirtyDayInput {
  /** Each saved document: when it was uploaded and when its records were written. */
  saved: { uploadedAt: Date; savedAt: Date }[]
  /** Values saved in the last 30 days that arbor read (they carry the text they were read from). */
  valuesRead: number
  /** When the document waiting longest arrived; null when none waits. */
  oldestWaitingSince: Date | null
}

export function lastThirtyDays(input: ThirtyDayInput, now: Date) {
  const since = now.getTime() - 30 * DAY
  const recent = input.saved.filter(s => s.savedAt.getTime() >= since)
  const waits = recent.map(s => s.savedAt.getTime() - s.uploadedAt.getTime()).sort((a, b) => a - b)
  return {
    documentsSaved: recent.length,
    valuesRead: input.valuesRead,
    /** The middle time from upload to saved. */
    uploadToSaved: waits.length ? span(waits[Math.floor(waits.length / 2)]) : null,
    oldestWaiting: input.oldestWaitingSince ? span(now.getTime() - input.oldestWaitingSince.getTime()) : null,
  }
}

const change = (now: number, before: number) =>
  now === before
    ? 'no change'
    : `${now > before ? '+' : '−'}${Math.abs(now - before).toLocaleString('en-GB')}`

const middle = (spans: number[]) => {
  const sorted = [...spans].sort((a, b) => a - b)
  return sorted.length ? span(sorted[Math.floor(sorted.length / 2)]) : null
}

/**
 * The last 30 days beside the 30 days before (owner, 25 December 2026):
 * documents saved, values arbor read, and the middle time from upload to saved.
 */
export function compareWindows(
  input: { saved: { uploadedAt: Date; savedAt: Date }[]; valuesRead: number; valuesReadBefore: number },
  now: Date,
) {
  const start = now.getTime() - 30 * DAY
  const before = start - 30 * DAY
  const current = input.saved.filter(s => s.savedAt.getTime() >= start)
  const previous = input.saved.filter(s => s.savedAt.getTime() >= before && s.savedAt.getTime() < start)
  const waits = (list: typeof current) => list.map(s => s.savedAt.getTime() - s.uploadedAt.getTime())
  return {
    documentsSaved: { now: current.length, change: change(current.length, previous.length) },
    valuesRead: { now: input.valuesRead, change: change(input.valuesRead, input.valuesReadBefore) },
    uploadToSaved: { now: middle(waits(current)), before: middle(waits(previous)) },
  }
}

/** Each label's share of the saved figures, leaving out labels with none. */
export function trustShares(tiers: { A: number; B: number; C: number }) {
  const total = tiers.A + tiers.B + tiers.C
  if (total === 0) return []
  return (
    [
      ['Verified', 'A'],
      ['Declared', 'B'],
      ['Estimated', 'C'],
    ] as const
  )
    .filter(([, t]) => tiers[t] > 0)
    .map(([label, tier]) => ({ label, tier, share: `${Math.round((100 * tiers[tier]) / total)}%` }))
}
