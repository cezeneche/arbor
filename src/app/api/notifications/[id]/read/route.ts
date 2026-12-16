// Put a notice away once read (refocus 4E.12). Only the organisation's own.
import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { requireAuth } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireAuth()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params
  const done = await prisma.notification.updateMany({
    where: { id, entityId, readAt: null },
    data: { readAt: new Date() },
  })
  if (done.count === 0) return err('Notice not found', 'NOT_FOUND', 404)
  return ok({ read: true })
}
