// Layer 3, read-only: an organisation's latest documents, each followed from
// arrival to saved (refocus 4H.1), for the Overview's recent list.
import { prisma } from '@/lib/prisma'
import { journeyOf, type JourneyInput } from '@/lib/workspace/journey'
import type { InboxItem } from '@/components/InboxList'

export async function recentDocuments(entityId: string, take: number): Promise<InboxItem[]> {
  const documents = await prisma.document.findMany({
    where: { entityId },
    orderBy: { submittedAt: 'desc' },
    take,
    select: {
      id: true,
      fileName: true,
      status: true,
      submittedAt: true,
      extractionJobs: {
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: { status: true, completedAt: true },
      },
    },
  })
  // When each saved document's records were written.
  const saved = await prisma.dataRecord.groupBy({
    by: ['documentId'],
    where: { entityId, documentId: { in: documents.filter(d => d.status === 'ACCEPTED').map(d => d.id) } },
    _min: { submittedAt: true },
  })
  const savedAt = new Map(saved.map(s => [s.documentId, s._min.submittedAt]))
  return documents.map(d => {
    const j = journeyOf({
      status: d.status as JourneyInput['status'],
      submittedAt: d.submittedAt,
      job: d.extractionJobs[0] ?? null,
      savedAt: savedAt.get(d.id) ?? null,
    })
    return {
      id: d.id,
      fileName: d.fileName,
      stage: j.stage,
      sentence: j.sentence,
      steps: j.steps.map(s => ({ label: s.label, at: s.at ? s.at.toISOString() : null })),
    }
  })
}
