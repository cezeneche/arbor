// Layer 3. Which typed facts leave Arbor with a set of figures (refocus 4G.1).
// Read-only, pure.
//
// Grants, exports and shares are decided on figures: a domain, a period, a
// field. Facts have none of those, so a fact goes out only where the figures
// it describes go out:
// - a fact named on a line or a spreadsheet row, with that line's figures;
// - a fact of the document as a whole, with any of that document's figures.
// So no path shows a fact about something it does not also show.

import type { PrismaClient } from '@prisma/client'
import type { AuditEvent, AuditFact } from '@/lib/audit-package/generator'

export interface OutFact {
  id: string
  documentId: string | null
  eventId: string | null
  /** Named on a line or a row, not on the document as a whole. */
  rowLevel: boolean
  name: string
}

export interface OutFigure {
  documentId: string | null
  eventId: string | null
}

export function factsGoingOut<F extends OutFact>(facts: readonly F[], figures: readonly OutFigure[]): F[] {
  const documents = new Set(figures.flatMap(f => (f.documentId ? [f.documentId] : [])))
  const events = new Set(figures.flatMap(f => (f.eventId ? [f.eventId] : [])))
  return facts.filter(f =>
    f.rowLevel
      ? f.eventId !== null && events.has(f.eventId)
      : f.documentId !== null && documents.has(f.documentId),
  )
}

// ---- Reading them (read-only) ----

type Db = Pick<PrismaClient, 'fact' | 'event'>

/** A stored fact's value as plain text: a date as ISO, money as its decimal. */
function valueOf(f: {
  valueType: string
  valueText: string | null
  valueDate: Date | null
  valueAmount: { toString(): string } | null
  valueBoolean: boolean | null
}): string | null {
  if (f.valueType === 'DATE') return f.valueDate ? f.valueDate.toISOString() : null
  if (f.valueType === 'MONEY') return f.valueAmount ? f.valueAmount.toString() : null
  if (f.valueType === 'BOOLEAN') return f.valueBoolean === null ? null : String(f.valueBoolean)
  return f.valueText
}

/**
 * The facts and events that go out with these figures, from their own
 * organisations only. Used by every way records leave Arbor (refocus 4G.1).
 */
export async function typedRecordsGoingOut(
  db: Db,
  figures: readonly (OutFigure & { entityId: string })[],
): Promise<{ facts: AuditFact[]; events: AuditEvent[] }> {
  const documentIds = [...new Set(figures.flatMap(f => (f.documentId ? [f.documentId] : [])))]
  const entityIds = [...new Set(figures.map(f => f.entityId))]
  if (documentIds.length === 0) return { facts: [], events: [] }
  const rows = await db.fact.findMany({
    where: { entityId: { in: entityIds }, documentId: { in: documentIds }, isActive: true },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      entityId: true,
      documentId: true,
      eventId: true,
      name: true,
      valueType: true,
      valueText: true,
      valueDate: true,
      valueAmount: true,
      currency: true,
      valueBoolean: true,
      trustTier: true,
      sourceText: true,
      auditHash: true,
      event: { select: { lineIndex: true } },
    },
  })
  const going = factsGoingOut(
    rows.map(r => ({ ...r, rowLevel: r.event?.lineIndex !== null && r.event?.lineIndex !== undefined })),
    figures,
  )
  const facts: AuditFact[] = going.map(f => ({
    id: f.id,
    entityId: f.entityId,
    documentId: f.documentId,
    eventId: f.eventId,
    name: f.name,
    valueType: f.valueType,
    value: valueOf(f),
    currency: f.currency,
    trustTier: f.trustTier,
    sourceText: f.sourceText,
    auditHash: f.auditHash,
  }))
  // The events of the figures and facts going out, and no others.
  const eventIds = [
    ...new Set([
      ...figures.flatMap(f => (f.eventId ? [f.eventId] : [])),
      ...facts.flatMap(f => (f.eventId ? [f.eventId] : [])),
    ]),
  ]
  const events: AuditEvent[] = eventIds.length
    ? (
        await db.event.findMany({
          where: { id: { in: eventIds }, entityId: { in: entityIds }, isActive: true },
          orderBy: { id: 'asc' },
          select: {
            id: true,
            entityId: true,
            documentId: true,
            kind: true,
            identity: true,
            lineIndex: true,
            periodStart: true,
            periodEnd: true,
            auditHash: true,
          },
        })
      ).map(e => ({
        ...e,
        periodStart: e.periodStart ? e.periodStart.toISOString() : null,
        periodEnd: e.periodEnd ? e.periodEnd.toISOString() : null,
      }))
    : []
  return { facts, events }
}

/**
 * Of the facts going out to a grantee, those its grants allow by name: a grant
 * that names its fields grants facts of those names only (refocus 4G.1).
 */
export function factsGrantedByName<F extends { entityId: string; name: string }>(
  facts: readonly F[],
  grantsOf: (entityId: string) => readonly { fieldNames?: string[] | null }[],
): F[] {
  return facts.filter(f =>
    grantsOf(f.entityId).some(
      g => !g.fieldNames || g.fieldNames.length === 0 || g.fieldNames.includes(f.name),
    ),
  )
}
