// Layer 3, read-only: everything the Overview shows (refocus 4H.11), counted
// from what is stored. Kept apart from the page so a real database test runs
// these exact queries.
import { prisma } from '@/lib/prisma'
import { attentionItems, lastThirtyDays, overviewTotals } from '@/lib/workspace/overview'
import { loadDashboard } from '@/lib/layer3/dashboard-data'
import { emailNoticesFor } from '@/lib/layer3/email-notices'
import { loadReview } from '@/lib/review/load-review'
import { MAY_REPEAT } from '@/lib/review/review-filter'

const DAY = 86_400_000

export async function loadOverview(entityId: string, userId: string, now: Date) {
  const since = new Date(now.getTime() - 30 * DAY)
  const [
    byStatus,
    figuresSaved,
    review,
    home,
    notices,
    savedDocs,
    valuesFigures,
    valuesFacts,
    oldestWaiting,
  ] = await Promise.all([
    prisma.document.groupBy({ by: ['status'], where: { entityId }, _count: { _all: true } }),
    prisma.dataRecord.count({ where: { entityId, isActive: true } }),
    loadReview(entityId),
    loadDashboard(entityId, userId, now),
    emailNoticesFor(entityId),
    // When each document's records were first written: its save.
    prisma.dataRecord.groupBy({
      by: ['documentId'],
      where: { entityId, documentId: { not: null }, submittedAt: { gte: since } },
      _min: { submittedAt: true },
    }),
    // Values Arbor read, not typed: a read value keeps the text it was read from.
    prisma.dataRecord.count({
      where: {
        entityId,
        documentId: { not: null },
        submittedAt: { gte: since },
        sourceText: { not: null },
        NOT: [{ sourceText: '' }, { unit: 'acknowledgement' }],
      },
    }),
    prisma.fact.count({
      where: {
        entityId,
        documentId: { not: null },
        submittedAt: { gte: since },
        extractionMethod: 'DOCUMENT_AI',
        sourceText: { not: null },
        NOT: { sourceText: '' },
      },
    }),
    prisma.document.findFirst({
      where: { entityId, status: 'REVIEW_REQUIRED' },
      orderBy: { submittedAt: 'asc' },
      select: { submittedAt: true },
    }),
  ])

  const uploads = await prisma.document.findMany({
    where: { id: { in: savedDocs.map(d => d.documentId!).filter(Boolean) }, entityId },
    select: { id: true, submittedAt: true },
  })
  const uploadedAt = new Map(uploads.map(u => [u.id, u.submittedAt]))

  const statusCounts = Object.fromEntries(byStatus.map(r => [r.status, r._count._all]))
  const totals = overviewTotals(statusCounts, figuresSaved)
  const recent = lastThirtyDays(
    {
      saved: savedDocs
        .filter(d => d.documentId && uploadedAt.has(d.documentId) && d._min.submittedAt)
        .map(d => ({ uploadedAt: uploadedAt.get(d.documentId!)!, savedAt: d._min.submittedAt! })),
      valuesRead: valuesFigures + valuesFacts,
      oldestWaitingSince: oldestWaiting?.submittedAt ?? null,
    },
    now,
  )
  const attention = attentionItems({
    overdue: (home?.tasks ?? [])
      .filter(t => t.deadline && new Date(t.deadline) < now)
      .sort((a, b) => a.deadline!.localeCompare(b.deadline!))
      .slice(0, 3)
      .map(t => ({ title: t.title, deadline: t.deadline!, href: t.href })),
    waiting: review.entries.length,
    duplicates: review.entries.filter(
      e => e.reasons.includes('Same file as an earlier one') || e.reasons.includes(MAY_REPEAT),
    ).length,
    couldNotRead: statusCounts.REJECTED ?? 0,
    savedWithProblem: review.flaggedItems.length,
    emailsNotTaken: notices.length,
  })

  return { attention, totals, recent }
}
