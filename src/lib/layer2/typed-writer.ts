// Layer 2 — the one way events and typed facts are written (refocus 4C.3).
//
// docs/design/typed-records.md. An event is one line, row or period of a
// document; a fact is one typed value that is not a measurement. Like
// writeRecordWithAuditEntry, each write here creates the row, appends its
// version-2 chain entry and stores the entry's hash on the row, so the row and
// the chain always agree.
//
// Every rule is checked before the first write, so a refusal leaves nothing to
// roll back. The caller runs these inside runSerializable(): the transaction is
// what makes an event, its facts and its figures commit together or not at all.
//
// Trust tier at write time, by the same rules as figures:
//   - Verified needs the document and the source text the value was read from,
//     and never comes from a value a person typed in (refocus 4A.5);
//   - Estimated is never produced for a typed fact: it means a published default,
//     and a name, date or reference has none.
import type { EventKind, ExtractionMethod, Prisma, TrustTier } from '@prisma/client'
import { appendAuditEntry } from './audit-append'
import {
  factValueText,
  stableJson,
  type EventAuditPayload,
  type FactValue,
  type FactAuditPayload,
  type WithdrawalAuditPayload,
} from './audit-chain'
import { writeRecordWithAuditEntry, type RecordInput } from './record-writer'

export { factValueText, type FactValue }

type TxClient = Pick<Prisma.TransactionClient, 'event' | 'fact' | 'dataRecord' | 'auditEntry'>

/** A typed record that breaks a storage rule. Nothing has been written when it is thrown. */
export class TypedRecordError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TypedRecordError'
  }
}

export interface EventInput {
  entityId: string
  documentId?: string | null
  /** Position of the line in its document, 0-based; null for a whole-document event. */
  lineIndex?: number | null
  kind: EventKind
  /** When two events are the same one. Supersession matches on it (4C.4). */
  identity: string
  periodStart?: Date | null
  periodEnd?: Date | null
  partyId?: string | null
  productId?: string | null
  siteId?: string | null
  /** Where in the source: page and box, sheet and cell, path, span, or line and columns. */
  sourceRef?: unknown
  submittedById: string
}

export interface FactInput {
  entityId: string
  documentId?: string | null
  eventId?: string | null
  /** The field, in the admissibility spec's names, e.g. `invoice_number`. */
  name: string
  value: FactValue
  sourceText?: string | null
  sourceRef?: unknown
  confidenceScore?: number
  trustTier: TrustTier
  extractionMethod: ExtractionMethod
  submittedById: string
}

const FIELD_NAME = /^[a-z][a-z0-9_]{0,99}$/
const MONEY = /^-?\d{1,16}(\.\d{1,4})?$/
const CURRENCY = /^[A-Z]{3}$/
/** Generous: a list of lines kept as written until 4E.1 can be long. */
export const MAX_FACT_TEXT = 200_000

function checkEvent(input: EventInput): void {
  if (!input.identity.trim()) throw new TypedRecordError('An event needs an identity.')
  if (input.lineIndex != null && (!Number.isInteger(input.lineIndex) || input.lineIndex < 0)) {
    throw new TypedRecordError('A line index is a whole number from 0.')
  }
  if (input.periodStart && input.periodEnd && input.periodEnd.getTime() < input.periodStart.getTime()) {
    throw new TypedRecordError('The end of the period must not come before its start.')
  }
}

function checkFact(input: FactInput): void {
  if (!FIELD_NAME.test(input.name)) {
    throw new TypedRecordError(`"${input.name}" is not a field name.`)
  }
  const confidence = input.confidenceScore ?? 1
  if (!(confidence >= 0 && confidence <= 1)) {
    throw new TypedRecordError('A confidence score is between 0 and 1.')
  }
  if (input.trustTier === 'C') {
    throw new TypedRecordError('A typed fact is never Estimated: there is no published default for it.')
  }
  if (input.trustTier === 'A') {
    if (!input.documentId) throw new TypedRecordError('A Verified fact needs its document.')
    if (!input.sourceText?.trim()) {
      throw new TypedRecordError('A Verified fact needs the text it was read from.')
    }
    if (input.extractionMethod === 'MANUAL_ENTRY') {
      throw new TypedRecordError('A value a person typed in is Declared, not Verified.')
    }
  }
  const v = input.value
  switch (v.type) {
    case 'TEXT':
    case 'IDENTIFIER':
    case 'CODE':
      if (!v.text.trim()) throw new TypedRecordError(`${input.name} is empty.`)
      if (v.text.length > MAX_FACT_TEXT) throw new TypedRecordError(`${input.name} is too long.`)
      break
    case 'DATE':
      if (Number.isNaN(v.date.getTime())) throw new TypedRecordError(`${input.name} is not a date.`)
      break
    case 'MONEY':
      if (!MONEY.test(v.amount)) {
        throw new TypedRecordError(`${input.name} is not an amount (digits, a point, up to 4 decimals).`)
      }
      if (!CURRENCY.test(v.currency)) {
        throw new TypedRecordError(`${input.name} needs a three-letter currency code.`)
      }
      break
    case 'BOOLEAN':
      break
    default:
      throw new TypedRecordError(`${input.name} has an unknown type.`)
  }
}

/** The row's value columns: the one its type names, every other one empty. */
function valueColumns(value: FactValue) {
  return {
    valueText:
      value.type === 'TEXT' || value.type === 'IDENTIFIER' || value.type === 'CODE'
        ? value.text.trim()
        : null,
    valueDate: value.type === 'DATE' ? value.date : null,
    valueAmount: value.type === 'MONEY' ? factValueText(value) : null,
    currency: value.type === 'MONEY' ? value.currency : null,
    valueBoolean: value.type === 'BOOLEAN' ? value.value : null,
  }
}

async function writeCheckedEvent(
  tx: TxClient,
  input: EventInput,
): Promise<{ eventId: string; hash: string }> {
  const sourceRef = input.sourceRef ?? null
  const row = await tx.event.create({
    data: {
      entityId: input.entityId,
      documentId: input.documentId ?? null,
      lineIndex: input.lineIndex ?? null,
      kind: input.kind,
      identity: input.identity.trim(),
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
      partyId: input.partyId ?? null,
      productId: input.productId ?? null,
      siteId: input.siteId ?? null,
      sourceRef: sourceRef === null ? undefined : (sourceRef as Prisma.InputJsonValue),
      submittedById: input.submittedById,
      auditHash: '',
    },
    select: { id: true },
  })

  const payload: EventAuditPayload = {
    v: 2,
    kind: 'event',
    recordId: row.id,
    entityId: input.entityId,
    documentId: input.documentId ?? null,
    lineIndex: input.lineIndex ?? null,
    eventKind: input.kind,
    identity: input.identity.trim(),
    periodStart: input.periodStart?.toISOString() ?? null,
    periodEnd: input.periodEnd?.toISOString() ?? null,
    partyId: input.partyId ?? null,
    productId: input.productId ?? null,
    siteId: input.siteId ?? null,
    sourceRef: stableJson(sourceRef),
    submittedAt: new Date().toISOString(),
    submittedById: input.submittedById,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: input.entityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.event.update({ where: { id: row.id }, data: { auditHash: hash } })
  return { eventId: row.id, hash }
}

async function writeCheckedFact(tx: TxClient, input: FactInput): Promise<{ factId: string; hash: string }> {
  const sourceRef = input.sourceRef ?? null
  const confidence = input.confidenceScore ?? 1
  const row = await tx.fact.create({
    data: {
      entityId: input.entityId,
      documentId: input.documentId ?? null,
      eventId: input.eventId ?? null,
      name: input.name,
      valueType: input.value.type,
      ...valueColumns(input.value),
      sourceText: input.sourceText ?? null,
      sourceRef: sourceRef === null ? undefined : (sourceRef as Prisma.InputJsonValue),
      confidenceScore: confidence,
      trustTier: input.trustTier,
      extractionMethod: input.extractionMethod,
      submittedById: input.submittedById,
      auditHash: '',
    },
    select: { id: true },
  })

  const payload: FactAuditPayload = {
    v: 2,
    kind: 'fact',
    recordId: row.id,
    entityId: input.entityId,
    documentId: input.documentId ?? null,
    eventId: input.eventId ?? null,
    name: input.name,
    valueType: input.value.type,
    value: factValueText(input.value),
    currency: input.value.type === 'MONEY' ? input.value.currency : null,
    sourceText: input.sourceText ?? null,
    sourceRef: stableJson(sourceRef),
    trustTier: input.trustTier,
    confidenceScore: confidence,
    extractionMethod: input.extractionMethod,
    submittedAt: new Date().toISOString(),
    submittedById: input.submittedById,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: input.entityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.fact.update({ where: { id: row.id }, data: { auditHash: hash } })
  return { factId: row.id, hash }
}

export async function writeEventWithAuditEntry(
  tx: TxClient,
  input: EventInput,
): Promise<{ eventId: string; hash: string }> {
  checkEvent(input)
  return writeCheckedEvent(tx, input)
}

export async function writeFactWithAuditEntry(
  tx: TxClient,
  input: FactInput,
): Promise<{ factId: string; hash: string }> {
  checkFact(input)
  return writeCheckedFact(tx, input)
}

/** What a fact or a figure in a group says for itself; the event supplies the rest. */
export type GroupFact = Omit<FactInput, 'entityId' | 'documentId' | 'eventId' | 'submittedById'>
export type GroupRecord = Omit<RecordInput, 'entityId' | 'documentId' | 'eventId' | 'submittedById'>

/**
 * An event with its facts and its figures. Each fact and figure takes the
 * event's organisation, document and submitter, and points at the event.
 * Everything is checked before the first write. Run inside runSerializable():
 * the transaction makes the group all or nothing.
 */
export async function writeEventGroup(
  tx: TxClient,
  group: { event: EventInput; facts: GroupFact[]; records: GroupRecord[] },
): Promise<{ eventId: string; factIds: string[]; recordIds: string[] }> {
  const { event } = group
  const shared = {
    entityId: event.entityId,
    documentId: event.documentId ?? null,
    submittedById: event.submittedById,
  }
  checkEvent(event)
  for (const f of group.facts) checkFact({ ...f, ...shared })

  const { eventId } = await writeCheckedEvent(tx, event)
  const factIds: string[] = []
  for (const f of group.facts) {
    factIds.push((await writeCheckedFact(tx, { ...f, ...shared, eventId })).factId)
  }
  const recordIds: string[] = []
  for (const r of group.records) {
    const result = await writeRecordWithAuditEntry(tx, {
      ...r,
      entityId: shared.entityId,
      documentId: shared.documentId ?? undefined,
      submittedById: shared.submittedById,
      eventId,
    })
    recordIds.push(result.recordId)
  }
  return { eventId, factIds, recordIds }
}

/**
 * Takes an event or a fact out of the active set, with its own chain entry.
 * Nothing is deleted: the row stays readable from the entries that name it.
 */
export async function withdrawTypedRecord(
  tx: TxClient,
  w: {
    target: 'event' | 'fact'
    id: string
    entityId: string
    documentId: string | null
    at: Date
    byId: string
    reason: string
  },
): Promise<void> {
  const payload: WithdrawalAuditPayload = {
    v: 2,
    kind: 'withdrawal',
    recordId: w.id,
    entityId: w.entityId,
    target: w.target,
    documentId: w.documentId,
    reason: w.reason,
    submittedAt: w.at.toISOString(),
    submittedById: w.byId,
  }
  await appendAuditEntry(tx, { entityId: w.entityId, recordId: w.id, eventType: 'WITHDRAWN', payload })
  if (w.target === 'event') {
    await tx.event.update({ where: { id: w.id }, data: { isActive: false } })
  } else {
    await tx.fact.update({ where: { id: w.id }, data: { isActive: false } })
  }
}
