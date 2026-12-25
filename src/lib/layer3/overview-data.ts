// Layer 3, read-only: everything the Overview shows (refocus 4H.11), counted
// from what is stored. Kept apart from the page so a real database test runs
// these exact queries.
import { prisma } from '@/lib/prisma'
import {
  attentionItems,
  compareWindows,
  lastThirtyDays,
  overviewTotals,
  trustShares,
} from '@/lib/workspace/overview'
import { recentDocuments } from '@/lib/layer3/recent-documents'
import { loadDashboard } from '@/lib/layer3/dashboard-data'
import { emailNoticesFor } from '@/lib/layer3/email-notices'
import { loadReview } from '@/lib/review/load-review'
import { MAY_REPEAT } from '@/lib/review/review-filter'

const DAY = 86_400_000

export async function loadOverview(entityId: string, userId: string, now: Date) {
  const since = new Date(now.getTime() - 30 * DAY)
  // The 30 days before, for the comparison (owner, 25 December 2026).
  const before = new Date(now.getTime() - 60 * DAY)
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
      where: { entityId, documentId: { not: null }, submittedAt: { gte: before } },
      _min: { submittedAt: true },
    }),
    // Values arbor read, not typed: a read value keeps the text it was read from.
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

  // The business picture (owner, 25 December 2026).
  const readBefore = {
    documentId: { not: null },
    submittedAt: { gte: before, lt: since },
    sourceText: { not: null },
  }
  const [suppliers, products, byTier, valuesFiguresBefore, valuesFactsBefore, grantees, latest] =
    await Promise.all([
      prisma.party.count({ where: { ownerEntityId: entityId, isActive: true } }),
      prisma.product.count({ where: { ownerEntityId: entityId, isActive: true } }),
      prisma.dataRecord.groupBy({
        by: ['trustTier'],
        where: { entityId, isActive: true },
        _count: { _all: true },
      }),
      prisma.dataRecord.count({
        where: { entityId, ...readBefore, NOT: [{ sourceText: '' }, { unit: 'acknowledgement' }] },
      }),
      prisma.fact.count({
        where: { entityId, ...readBefore, extractionMethod: 'DOCUMENT_AI', NOT: { sourceText: '' } },
      }),
      prisma.dataAccessGrant.findMany({
        where: { grantorEntityId: entityId, isActive: true, revokedAt: null },
        distinct: ['granteeEntityId'],
        select: { granteeEntityId: true },
      }),
      recentDocuments(entityId, 5),
    ])

  const uploads = await prisma.document.findMany({
    where: { id: { in: savedDocs.map(d => d.documentId!).filter(Boolean) }, entityId },
    select: { id: true, submittedAt: true },
  })
  const uploadedAt = new Map(uploads.map(u => [u.id, u.submittedAt]))

  const statusCounts = Object.fromEntries(byStatus.map(r => [r.status, r._count._all]))
  const totals = overviewTotals(statusCounts, figuresSaved)
  const saved = savedDocs
    .filter(d => d.documentId && uploadedAt.has(d.documentId) && d._min.submittedAt)
    .map(d => ({ uploadedAt: uploadedAt.get(d.documentId!)!, savedAt: d._min.submittedAt! }))
  const recent = lastThirtyDays(
    {
      saved,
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

  const tier = (t: string) => byTier.find(r => r.trustTier === t)?._count._all ?? 0
  return {
    attention,
    totals,
    recent,
    found: { suppliers, products },
    comparison: compareWindows(
      {
        saved,
        valuesRead: valuesFigures + valuesFacts,
        valuesReadBefore: valuesFiguresBefore + valuesFactsBefore,
      },
      now,
    ),
    trust: trustShares({ A: tier('A'), B: tier('B'), C: tier('C') }),
    coverage: (home?.domains ?? []).map(d => ({
      domain: d.domain,
      label: d.label,
      figures: d.count,
      upTo: d.latestPeriod,
    })),
    sharing: { links: home?.shares.length ?? 0, organisations: grantees.length },
    latest,
  }
}
