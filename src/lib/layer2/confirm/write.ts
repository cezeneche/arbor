// The confirmation's writes: one serializable transaction. Records, their
// supersessions, withdrawals and the document's status commit together or not
// at all, so there is no partial state.
import { ExtractionMethod, type Prisma, type TrustTier } from '@prisma/client'
import { writeRecordWithAuditEntry } from '../record-writer'
import { planOwnRecordReplacement } from '../own-record-replacement'
import { buildWithdrawalPayload } from '../document-removal'
import { appendAuditEntry } from '../audit-append'
import { computeStaleAfterDate } from '../staleness'
import { enqueueCbamHandoff, type CbamHandoffInput } from '../cbam-handoff'
import { assertRecordCapacity } from '@/lib/plan-guard'
import { isPositionalField, type PreparedField } from './prepare'
import {
  writeEventGroup,
  writeEventWithAuditEntry,
  writeFactWithAuditEntry,
  type GroupFact,
} from '../typed-writer'
import type { PlannedLine } from './lines'
import { createParty, findOrCreateProduct, findOrCreateSite, recordAlias } from '@/lib/parties/write'
import type { DocumentIdentity } from './identity'

export type SupersededScope = { domain: string; periodStart: Date; periodEnd: Date }

// Sentinels rather than returned errors, so a refusal aborts the transaction
// instead of half-writing. runSerializable rethrows anything that is not a
// write conflict, so they reach the route untouched.
export class AlreadyConfirmed extends Error {}
export class OverCapacity extends Error {
  constructor(readonly detail: string) {
    super(detail)
  }
}

export interface ConfirmationWrite {
  documentId: string
  entityId: string
  userId: string
  documentType: string
  cbamDocument: boolean
  prepared: readonly PreparedField[]
  trustTier: TrustTier
  onDuplicate: 'replace' | 'keep_both' | undefined
  /** Per field: the prior records the reviewer chose to replace. */
  replacePriorIds: Map<string, string[]>
  /** Recorded in the same transaction, so a confirmed CBAM document can never exist without it. */
  cbamHandoff: CbamHandoffInput | null
  /** A document addressed to another name the person said is theirs (refocus 4A.3). */
  ownershipAnswer?: { fieldName: string; addressedTo: string } | null
  /**
   * What the document is of (refocus 4C.4, ./identity.ts). With one, the
   * document's figures are written under an event that carries it, and only
   * the same identity, chosen by the person, or this document's own earlier
   * save is replaced. Without one, today's rule applies unchanged.
   */
  identity?: DocumentIdentity | null
  /** The confirmed values that are not figures, as typed facts (refocus 4C.5, 4C.6). */
  facts?: readonly GroupFact[]
  /** The document's own period, for an event with no figures to take one from. */
  period?: { start: Date; end: Date } | null
  /** Each line of the document, as its own event (refocus 4E.1). */
  lines?: readonly PlannedLine[]
  /** The supplier named on the document, and what a person decided about it (refocus 4E.3). */
  supplier?: SupplierDecision | null
  /** The meter a bill is for: it identifies the site (refocus 4E.4). */
  site?: { meterRef: string; name: string | null } | null
  /** Products and materials named on the document (refocus 4E.4). */
  products?: readonly string[]
}

export type SupplierDecision =
  | { name: string; action: 'known' }
  | { name: string; action: 'new' }
  | { name: string; action: 'same'; partyId: string }
  | { name: string; action: 'different'; partyId: string }

/**
 * Runs inside runSerializable, which reruns it after a write conflict.
 * Everything it decides comes back as its return value: state kept outside it
 * would carry over from an attempt that never committed.
 */
export async function writeConfirmation(
  tx: Prisma.TransactionClient,
  w: ConfirmationWrite,
): Promise<{ recordIds: string[]; supersededScopes: SupersededScope[] }> {
  const recordIds: string[] = []
  const supersededScopes: SupersededScope[] = []

  // The interactive confirm path wrote records without ever consulting the
  // plan cap. Counted inside the transaction that writes, so concurrent
  // confirmations cannot both take the last of the allowance.
  const lineRecords = (w.lines ?? []).reduce((n, l) => n + l.records.length, 0)
  const capacity = await assertRecordCapacity(w.entityId, w.prepared.length + lineRecords, tx)
  if (!capacity.allowed) throw new OverCapacity(capacity.reason!)

  // Claim the document inside the transaction. The route's status check is a
  // fast path for the common case; on its own it left a window in which two
  // confirmations in flight together both passed it and both wrote a full set
  // of records.
  const claimed = await tx.document.updateMany({
    where: {
      id: w.documentId,
      entityId: w.entityId,
      OR: [
        { status: { notIn: ['ACCEPTED', 'WITHDRAWN'] } },
        { status: 'ACCEPTED', autoAcceptedAt: { not: null } },
      ],
    },
    data: { status: 'ACCEPTED', autoAcceptedAt: null },
  })
  if (claimed.count === 0) throw new AlreadyConfirmed()

  // Records this document already wrote — auto-accepted, or left behind when
  // the constraint gate sent it back to review — are replaced by this
  // confirmation, whatever the period or the duplicate choice.
  const own = await tx.dataRecord.findMany({
    where: { documentId: w.documentId, isActive: true },
    select: {
      id: true,
      entityId: true,
      domain: true,
      fieldName: true,
      value: true,
      unit: true,
      originalValue: true,
      originalUnit: true,
      periodStart: true,
      periodEnd: true,
      trustTier: true,
      confidenceScore: true,
      sourceText: true,
      documentId: true,
      extractionMethod: true,
    },
  })
  const ownPlan = planOwnRecordReplacement(
    own,
    w.prepared.map(p => p.field.fieldName),
  )

  // The event the document's figures and facts belong to (refocus 4C.4, 4C.5).
  // A document nothing identifies still gets one to hold its facts; its
  // figures then keep today's rule, so they are not linked to it.
  const starts = w.prepared.map(p => p.periodStart.getTime())
  const ends = w.prepared.map(p => p.periodEnd.getTime())
  const documentEventId = await writeDocumentEvent(tx, {
    documentId: w.documentId,
    entityId: w.entityId,
    userId: w.userId,
    identity: w.identity ?? null,
    facts: w.facts ?? [],
    period: starts.length
      ? { start: new Date(Math.min(...starts)), end: new Date(Math.max(...ends)) }
      : (w.period ?? null),
    replaceSameIdentity: w.onDuplicate === 'replace',
  })
  const eventId = w.identity ? documentEventId : null

  for (const { field, rawNum, siValue, siUnit, periodStart, periodEnd } of w.prepared) {
    // Supersede any existing active records for the same entity+domain+fieldName+period.
    // keep_both means exactly that: write alongside, supersede nothing.
    //
    // A positional goods-line field supersedes nothing either, for the same
    // reason it is not a duplicate candidate: matching on `lines[0].*` would
    // retire another shipment's first goods line because this document also
    // has one.
    //
    // An identified document drops the field-and-period match: two sites' bills
    // for one month match on it and are not the same thing (refocus 4C.4). It
    // replaces only what the person chose to replace, and its own records.
    const ownIds = ownPlan.supersedeByField.get(field.fieldName) ?? []
    const prior =
      w.onDuplicate === 'keep_both' || isPositionalField(w.cbamDocument, field.fieldName)
        ? ownIds.map(id => ({ id }))
        : await tx.dataRecord.findMany({
            where: {
              entityId: w.entityId,
              isActive: true,
              OR: [
                ...(eventId
                  ? []
                  : [{ domain: field.domain, fieldName: field.fieldName, periodStart, periodEnd }]),
                { id: { in: w.replacePriorIds.get(field.fieldName) ?? [] } },
                { id: { in: ownIds } },
              ],
            },
            select: { id: true },
          })

    const result = await writeRecordWithAuditEntry(
      tx,
      {
        entityId: w.entityId,
        domain: field.domain,
        fieldName: field.fieldName,
        value: siValue,
        unit: siUnit,
        originalValue: rawNum,
        originalUnit: field.confirmedUnit ?? 'unknown',
        periodStart,
        periodEnd,
        trustTier: w.trustTier,
        extractionMethod: ExtractionMethod.DOCUMENT_AI,
        submittedById: w.userId,
        documentId: w.documentId,
        sourceText: field.sourceText,
        confidenceScore: field.confidenceScore,
        staleAfterDate: computeStaleAfterDate(w.documentType, periodEnd),
        eventId,
      },
      'CREATED',
    )

    if (prior.length > 0) {
      await tx.dataRecord.updateMany({
        where: { id: { in: prior.map(p => p.id) } },
        data: { isActive: false, supersededById: result.recordId },
      })
      supersededScopes.push({ domain: field.domain, periodStart, periodEnd })
    }

    recordIds.push(result.recordId)
  }

  // An earlier record whose field the reviewer cleared: nothing replaces it,
  // and the figure it holds is one the reviewer says the document does not
  // state. Withdrawn, with its chain entry, rather than left standing.
  const ownById = new Map(own.map(r => [r.id, r]))
  for (const recordId of ownPlan.withdraw) {
    await appendAuditEntry(tx, {
      entityId: w.entityId,
      recordId,
      eventType: 'WITHDRAWN',
      payload: buildWithdrawalPayload(ownById.get(recordId)!, { at: new Date(), byId: w.userId }),
    })
    await tx.dataRecord.update({ where: { id: recordId }, data: { isActive: false } })
  }

  // Each line, as its own event with its facts and figure (refocus 4E.1). The
  // same document read again replaces its lines one for one.
  for (const line of w.lines ?? []) {
    const written = await writeEventGroup(tx, {
      event: { ...line.event, entityId: w.entityId, documentId: w.documentId, submittedById: w.userId },
      facts: line.facts,
      records: line.records,
    })
    recordIds.push(...written.recordIds)
    if (w.identity && w.onDuplicate === 'replace') {
      const old = await tx.event.findMany({
        where: {
          entityId: w.entityId,
          isActive: true,
          identity: line.event.identity,
          id: { not: written.eventId },
        },
        select: { id: true },
      })
      if (old.length > 0) {
        const ids = old.map(e => e.id)
        await tx.event.updateMany({
          where: { id: { in: ids } },
          data: { isActive: false, supersededById: written.eventId },
        })
        await tx.dataRecord.updateMany({
          where: { eventId: { in: ids }, isActive: true },
          data: { isActive: false, supersededById: written.recordIds[0] ?? null },
        })
        await tx.fact.updateMany({
          where: { eventId: { in: ids }, isActive: true },
          data: { isActive: false },
        })
      }
    }
  }

  // The supplier (refocus 4E.3): a new name becomes one of the organisation's
  // suppliers; a proposed match is kept, or refused for good, as the person said.
  if (w.supplier) {
    const s = w.supplier
    if (s.action === 'new' || s.action === 'different') {
      await createParty(tx, { ownerEntityId: w.entityId, name: s.name, userId: w.userId })
    }
    if (s.action === 'same' || s.action === 'different') {
      await recordAlias(tx, {
        ownerEntityId: w.entityId,
        partyId: s.partyId,
        text: s.name,
        same: s.action === 'same',
        userId: w.userId,
      })
    }
  }

  // The site a meter belongs to, and the products named (refocus 4E.4): found,
  // or new. Two different names stay two products until a person joins them.
  if (w.site) {
    await findOrCreateSite(tx, {
      ownerEntityId: w.entityId,
      meterRef: w.site.meterRef,
      name: w.site.name,
      userId: w.userId,
    })
  }
  for (const name of new Set((w.products ?? []).map(p => p.trim()).filter(Boolean))) {
    await findOrCreateProduct(tx, { ownerEntityId: w.entityId, name, userId: w.userId })
  }

  if (w.cbamHandoff) await enqueueCbamHandoff(tx, w.cbamHandoff)

  // The answer is its own chain entry, as sign-up records the terms: the
  // records' own entries are unchanged, so no hash is built differently.
  if (w.ownershipAnswer) {
    const at = new Date().toISOString()
    const recordId = `consent_ownership_${w.documentId}_${Date.now()}`
    await appendAuditEntry(tx, {
      entityId: w.entityId,
      recordId,
      eventType: 'OWNERSHIP_CONFIRMED',
      payload: {
        recordId,
        entityId: w.entityId,
        domain: 'COMPLIANCE',
        fieldName: 'addressed_to_us',
        value: 1,
        unit: 'acknowledgement',
        originalValue: 1,
        originalUnit: 'acknowledgement',
        periodStart: at,
        periodEnd: at,
        trustTier: 'A',
        confidenceScore: 1.0,
        sourceText: `This document's ${w.ownershipAnswer.fieldName} reads "${w.ownershipAnswer.addressedTo}". The person saving it confirmed it is this organisation's own (for example a trading name or a group company).`,
        documentId: w.documentId,
        extractionMethod: 'MANUAL_ENTRY',
        submittedAt: at,
        submittedById: w.userId,
      },
    })
  }

  return { recordIds, supersededScopes }
}

/**
 * A document's event and its typed facts, with their chain entries (refocus
 * 4C.4, 4C.5, 4C.7). Written only when the document has an identity or facts;
 * returns the event's id, or null when nothing was written.
 *
 * The event replaces this document's own earlier event and, when
 * `replaceSameIdentity`, an earlier event with the same identity: the same
 * thing read again. Each new fact replaces the same-named fact of a replaced
 * event; a replaced event's other facts leave the active set with it, since the
 * document that stated them was replaced. Nothing is deleted.
 */
export async function writeDocumentEvent(
  tx: Prisma.TransactionClient,
  d: {
    documentId: string
    entityId: string
    userId: string
    identity: DocumentIdentity | null
    facts: readonly GroupFact[]
    period: { start: Date; end: Date } | null
    replaceSameIdentity: boolean
  },
): Promise<string | null> {
  if (!d.identity && d.facts.length === 0) return null
  const identity = d.identity ?? { kind: 'OTHER' as const, identity: `document:${d.documentId}` }
  const { eventId } = await writeEventWithAuditEntry(tx, {
    entityId: d.entityId,
    documentId: d.documentId,
    kind: identity.kind,
    identity: identity.identity,
    periodStart: d.period?.start ?? null,
    periodEnd: d.period?.end ?? null,
    submittedById: d.userId,
  })

  const replaced = await tx.event.findMany({
    where: {
      entityId: d.entityId,
      isActive: true,
      id: { not: eventId },
      OR: [
        { documentId: d.documentId },
        ...(d.identity && d.replaceSameIdentity ? [{ identity: d.identity.identity }] : []),
      ],
    },
    select: { id: true },
  })
  if (replaced.length > 0) {
    await tx.event.updateMany({
      where: { id: { in: replaced.map(e => e.id) } },
      data: { isActive: false, supersededById: eventId },
    })
  }

  const newFactByName = new Map<string, string>()
  for (const f of d.facts) {
    const { factId } = await writeFactWithAuditEntry(tx, {
      ...f,
      entityId: d.entityId,
      documentId: d.documentId,
      eventId,
      submittedById: d.userId,
    })
    newFactByName.set(f.name, factId)
  }
  if (replaced.length > 0) {
    const old = await tx.fact.findMany({
      where: { eventId: { in: replaced.map(e => e.id) }, isActive: true },
      select: { id: true, name: true },
    })
    for (const f of old) {
      await tx.fact.update({
        where: { id: f.id },
        data: { isActive: false, supersededById: newFactByName.get(f.name) ?? null },
      })
    }
  }
  return eventId
}
