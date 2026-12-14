// Undo a supplier match (refocus 4E.3): the name is no longer that supplier,
// and is never proposed for it again. Its own chain entry; nothing deleted, and
// no certified record changes, because the match lives only in the alias.
import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { runSerializable } from '@/lib/layer2/serializable'
import { AliasNotFound, undoAlias } from '@/lib/parties/write'

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params
  try {
    await runSerializable(tx =>
      undoAlias(tx, { ownerEntityId: entityId, aliasId: id, userId: session.user!.id! }),
    )
    return ok({ undone: true })
  } catch (e) {
    // Another organisation's alias reads as not found: nothing is learnt about it.
    if (e instanceof AliasNotFound) return err('That match was not found.', 'NOT_FOUND', 404)
    throw e
  }
}
