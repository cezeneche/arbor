// Turn the new workspace preview on or off, for this browser (refocus 4H, O7).
// Only a platform operator can: the owner approves it before anyone else sees it.
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAuth } from '@/lib/auth-helpers'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { err } from '@/lib/api-helpers'
import { WORKSPACE_COOKIE } from '@/lib/workspace/workspace'

const bodySchema = z.object({ on: z.boolean() })

export async function POST(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!
  const me = await prisma.user.findUnique({
    where: { id: getSessionUser(session).id as string },
    select: { isPlatformAdmin: true },
  })
  if (!me?.isPlatformAdmin) return err('Only an operator can preview the new workspace.', 'FORBIDDEN', 403)

  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Say on or off.', 'VALIDATION_ERROR', 400)

  const res = NextResponse.json({ on: parsed.data.on })
  if (parsed.data.on) {
    res.cookies.set(WORKSPACE_COOKIE, 'on', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 30 * 24 * 3600,
    })
  } else {
    res.cookies.delete(WORKSPACE_COOKIE)
  }
  return res
}
