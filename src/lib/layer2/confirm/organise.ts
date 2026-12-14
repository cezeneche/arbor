// Layer 2 — "Finish organising this document" (refocus 4C.7).
//
// A document saved before typed records has its figures, but not its
// references, dates and names. A person checks those values and saves them:
// the document gains its event and facts. Its certified records are never
// rewritten. They keep their rows, their version-1 chain entries and their
// hashes; linking them to the new event would change a row under an entry that
// says it has none.
import type { Prisma } from '@prisma/client'
import { writeEventGroup, type GroupFact } from '../typed-writer'
import type { PlannedLine } from './lines'
import type { DocumentIdentity } from './identity'
import { writeDocumentEvent } from './write'

/** The document is not one of this organisation's saved documents. */
export class NotOrganisable extends Error {}
/** The document already has its event: it was saved with typed records, or organised before. */
export class AlreadyOrganised extends Error {}

export async function writeOrganisation(
  tx: Prisma.TransactionClient,
  o: {
    documentId: string
    entityId: string
    userId: string
    identity: DocumentIdentity | null
    facts: readonly GroupFact[]
    period: { start: Date; end: Date } | null
    /** Its lines, each as its own event (refocus 4E.1). */
    lines?: readonly PlannedLine[]
  },
): Promise<{ eventId: string }> {
  const document = await tx.document.findFirst({
    where: { id: o.documentId, entityId: o.entityId, status: 'ACCEPTED' },
    select: { id: true },
  })
  if (!document) throw new NotOrganisable()
  // Inside the transaction, so two people organising at once cannot both write.
  if ((await tx.event.count({ where: { documentId: o.documentId, isActive: true } })) > 0) {
    throw new AlreadyOrganised()
  }
  const eventId = await writeDocumentEvent(tx, {
    documentId: o.documentId,
    entityId: o.entityId,
    userId: o.userId,
    identity: o.identity,
    facts: o.facts,
    period: o.period,
    replaceSameIdentity: false,
  })
  if (!eventId) throw new NotOrganisable()
  for (const line of o.lines ?? []) {
    await writeEventGroup(tx, {
      event: { ...line.event, entityId: o.entityId, documentId: o.documentId, submittedById: o.userId },
      facts: line.facts,
      records: line.records,
    })
  }
  return { eventId }
}
