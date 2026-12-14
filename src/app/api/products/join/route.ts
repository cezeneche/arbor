// Join two of the organisation's products that are one (refocus 4E.4): the
// second's name becomes an alias of the first, and the second leaves the
// active set, with its own chain entry. Only a person joins; nothing is deleted.
import { NextRequest } from 'next/server'
import { z } from 'zod'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { runSerializable } from '@/lib/layer2/serializable'
import { joinProducts, ProductNotFound } from '@/lib/parties/write'

const bodySchema = z.object({ keepId: z.string().min(1), mergeId: z.string().min(1) })

export async function POST(req: NextRequest) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const parsed = bodySchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)
  try {
    await runSerializable(tx =>
      joinProducts(tx, { ownerEntityId: entityId, ...parsed.data, userId: session.user!.id! }),
    )
    return ok({ joined: true })
  } catch (e) {
    // Another organisation's product reads as not found: nothing is learnt about it.
    if (e instanceof ProductNotFound) return err('Those products were not found.', 'NOT_FOUND', 404)
    throw e
  }
}
