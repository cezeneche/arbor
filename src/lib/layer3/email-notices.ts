// Layer 3. What emails brought and Arbor did not take in (refocus 4E.12), for
// the pages that show it. Read-only.
import { prisma } from '@/lib/prisma'
import type { EmailNotice } from '@/components/EmailNotices'

// What emails brought and Arbor did not take in, in the last 30 days, until put
// away (refocus 4E.12).
export async function emailNoticesFor(entityId: string): Promise<EmailNotice[]> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000)
  const rows = await prisma.notification.findMany({
    where: { entityId, type: 'EMAIL_NOT_ACCEPTED', readAt: null, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, createdAt: true, payload: true },
  })
  return rows.map(n => {
    const p = n.payload as Partial<Omit<EmailNotice, 'id' | 'createdAt'>>
    return {
      id: n.id,
      createdAt: n.createdAt.toISOString(),
      fromEmail: p.fromEmail ?? null,
      subject: p.subject ?? null,
      accepted: p.accepted ?? 0,
      leftOut: Array.isArray(p.leftOut) ? p.leftOut : [],
    }
  })
}
