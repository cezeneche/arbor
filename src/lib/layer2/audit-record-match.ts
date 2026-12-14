// Layer 2 — whether a chain entry still describes the record it names. Pure.
//
// The chain proves its entries were not edited; this proves the rows were not
// edited underneath them. Each entry is compared with the live record on the
// fields it attests to, and those depend on the event. A creation entry attests
// to the whole record, including who submitted it. A withdrawal entry echoes
// the record but is stamped with who withdrew it and when — comparing that
// actor against the original submitter reported every withdrawal made by a
// colleague as tampering.

import {
  factValueText,
  stableJson,
  type AuditPayload,
  type ChainPayload,
  type EventAuditPayload,
  type FactAuditPayload,
  type TypedAuditPayload,
} from './audit-chain'

export interface StoredRecordFields {
  domain: string
  fieldName: string
  value: number
  unit: string
  originalValue: number | null
  originalUnit: string | null
  periodStart: Date
  periodEnd: Date
  trustTier: string
  confidenceScore: number
  sourceText: string | null
  documentId: string | null
  extractionMethod: string
  submittedById: string
}

/** Events whose actor is the one acting on the record, not its submitter. */
const ACTOR_IS_NOT_SUBMITTER = new Set(['WITHDRAWN'])

/** The fields on which the entry and the record disagree. Empty means none. */
export function auditPayloadMismatches(
  eventType: string,
  p: AuditPayload,
  record: StoredRecordFields,
): string[] {
  const mismatches: string[] = []
  if (record.domain !== p.domain) mismatches.push('domain')
  if (record.fieldName !== p.fieldName) mismatches.push('fieldName')
  if (record.value !== p.value) mismatches.push('value')
  if (record.unit !== p.unit) mismatches.push('unit')
  // A record with no pre-normalisation figure was stored in the unit it arrived
  // in, and payloads say so (see buildWithdrawalPayload).
  if ((record.originalValue ?? record.value) !== p.originalValue) mismatches.push('originalValue')
  if ((record.originalUnit ?? record.unit) !== p.originalUnit) mismatches.push('originalUnit')
  // Compare period dates as ISO strings — DB returns Date objects, payload stores strings.
  if (new Date(record.periodStart).toISOString() !== p.periodStart) mismatches.push('periodStart')
  if (new Date(record.periodEnd).toISOString() !== p.periodEnd) mismatches.push('periodEnd')
  if (record.trustTier !== p.trustTier) mismatches.push('trustTier')
  if (record.confidenceScore !== p.confidenceScore) mismatches.push('confidenceScore')
  if ((record.sourceText ?? null) !== p.sourceText) mismatches.push('sourceText')
  if ((record.documentId ?? null) !== p.documentId) mismatches.push('documentId')
  if (record.extractionMethod !== p.extractionMethod) mismatches.push('extractionMethod')
  if (!ACTOR_IS_NOT_SUBMITTER.has(eventType) && record.submittedById !== p.submittedById) {
    mismatches.push('submittedById')
  }
  return mismatches
}

// Chain entries that record an event rather than a record — benchmark consent,
// an ingest batch, a third-party verification, a supplier keeping a flagged
// value with a note — carry a namespaced recordId that names no DataRecord.
const SYNTHETIC_RECORD_PREFIXES = ['consent_', 'batch_', 'verification_', 'flag_'] as const

export function isSyntheticRecordId(recordId: string): boolean {
  return SYNTHETIC_RECORD_PREFIXES.some(prefix => recordId.startsWith(prefix))
}

// ── Version 2 entries (refocus 4C.3) ──────────────────────────────────────
//
// A version-2 entry names an Event, a Fact, or a record read from a line. Each
// is compared with its live row on the fields the entry attests to, as
// auditPayloadMismatches does for version 1.

export interface StoredEventFields {
  documentId: string | null
  lineIndex: number | null
  kind: string
  identity: string
  periodStart: Date | null
  periodEnd: Date | null
  partyId: string | null
  productId: string | null
  siteId: string | null
  sourceRef: unknown
  submittedById: string
}

export interface StoredFactFields {
  documentId: string | null
  eventId: string | null
  name: string
  valueType: string
  valueText: string | null
  valueDate: Date | null
  /** Prisma returns a Decimal; anything with toFixed, or a decimal string. */
  valueAmount: { toFixed(digits: number): string } | string | null
  currency: string | null
  valueBoolean: boolean | null
  sourceText: string | null
  sourceRef: unknown
  trustTier: string
  confidenceScore: number
  extractionMethod: string
  submittedById: string
}

export interface StoredPartyFields {
  name: string
  identifiers: unknown
}

export interface StoredAliasFields {
  kind: string
  targetId: string
  text: string
  confirmedById: string
}

export interface ChainRows {
  records: Map<string, StoredRecordFields & { eventId?: string | null }>
  events: Map<string, StoredEventFields>
  facts: Map<string, StoredFactFields>
  /** Suppliers and aliases (refocus 4E.3); absent where a caller has none to check. */
  parties?: Map<string, StoredPartyFields>
  aliases?: Map<string, StoredAliasFields>
  products?: Map<string, { name: string; code: string | null }>
  sites?: Map<string, { name: string; meterRefs: string[] }>
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null)

function storedFactValueText(f: StoredFactFields): string | null {
  switch (f.valueType) {
    case 'TEXT':
    case 'IDENTIFIER':
    case 'CODE':
      return f.valueText
    case 'DATE':
      return iso(f.valueDate)
    case 'MONEY':
      if (f.valueAmount === null) return null
      return typeof f.valueAmount === 'string'
        ? factValueText({ type: 'MONEY', amount: f.valueAmount, currency: f.currency ?? '' })
        : f.valueAmount.toFixed(4)
    case 'BOOLEAN':
      return f.valueBoolean === null ? null : String(f.valueBoolean)
    default:
      return null
  }
}

function eventMismatches(p: EventAuditPayload, e: StoredEventFields): string[] {
  const m: string[] = []
  if (e.documentId !== p.documentId) m.push('documentId')
  if (e.lineIndex !== p.lineIndex) m.push('lineIndex')
  if (e.kind !== p.eventKind) m.push('kind')
  if (e.identity !== p.identity) m.push('identity')
  if (iso(e.periodStart) !== p.periodStart) m.push('periodStart')
  if (iso(e.periodEnd) !== p.periodEnd) m.push('periodEnd')
  if (e.partyId !== p.partyId) m.push('partyId')
  if (e.productId !== p.productId) m.push('productId')
  if (e.siteId !== p.siteId) m.push('siteId')
  if (stableJson(e.sourceRef) !== p.sourceRef) m.push('sourceRef')
  if (e.submittedById !== p.submittedById) m.push('submittedById')
  return m
}

function factMismatches(p: FactAuditPayload, f: StoredFactFields): string[] {
  const m: string[] = []
  if (f.documentId !== p.documentId) m.push('documentId')
  if (f.eventId !== p.eventId) m.push('eventId')
  if (f.name !== p.name) m.push('name')
  if (f.valueType !== p.valueType) m.push('valueType')
  if (storedFactValueText(f) !== p.value) m.push('value')
  if (f.currency !== p.currency) m.push('currency')
  if (f.sourceText !== p.sourceText) m.push('sourceText')
  if (stableJson(f.sourceRef) !== p.sourceRef) m.push('sourceRef')
  if (f.trustTier !== p.trustTier) m.push('trustTier')
  if (f.confidenceScore !== p.confidenceScore) m.push('confidenceScore')
  if (f.extractionMethod !== p.extractionMethod) m.push('extractionMethod')
  if (f.submittedById !== p.submittedById) m.push('submittedById')
  return m
}

/**
 * What is wrong between one chain entry and the row it names, as lines the
 * verify route reports. Empty means nothing. Handles both versions.
 */
export function chainEntryProblems(eventType: string, p: ChainPayload, rows: ChainRows): string[] {
  const altered = (id: string, fields: string[]) =>
    fields.length > 0 ? [`${id}: fields altered — ${fields.join(', ')}`] : []

  if ((p as { v?: unknown }).v === undefined) {
    const v1 = p as AuditPayload
    const record = rows.records.get(v1.recordId)
    if (!record) {
      return isSyntheticRecordId(v1.recordId) ? [] : [`${v1.recordId}: record missing from database`]
    }
    const fields = auditPayloadMismatches(eventType, v1, record)
    // A creation entry without an event attests that the record had none.
    // Withdrawal entries stay version 1 and do not repeat the event.
    if (eventType !== 'WITHDRAWN' && (record.eventId ?? null) !== null) fields.push('eventId')
    return altered(v1.recordId, fields)
  }

  const typed = p as TypedAuditPayload
  switch (typed.kind) {
    case 'record': {
      const record = rows.records.get(typed.recordId)
      if (!record) return [`${typed.recordId}: record missing from database`]
      const fields = auditPayloadMismatches(eventType, typed, record)
      if ((record.eventId ?? null) !== typed.eventId) fields.push('eventId')
      return altered(typed.recordId, fields)
    }
    case 'event': {
      const event = rows.events.get(typed.recordId)
      if (!event) return [`${typed.recordId}: event missing from database`]
      return altered(typed.recordId, eventMismatches(typed, event))
    }
    case 'fact': {
      const fact = rows.facts.get(typed.recordId)
      if (!fact) return [`${typed.recordId}: fact missing from database`]
      return altered(typed.recordId, factMismatches(typed, fact))
    }
    case 'party': {
      const party = rows.parties?.get(typed.recordId)
      if (!party) return [`${typed.recordId}: party missing from database`]
      const fields: string[] = []
      if (party.name !== typed.name) fields.push('name')
      if (stableJson(party.identifiers) !== typed.identifiers) fields.push('identifiers')
      return altered(typed.recordId, fields)
    }
    case 'product': {
      const product = rows.products?.get(typed.recordId)
      if (!product) return [`${typed.recordId}: product missing from database`]
      const fields: string[] = []
      if (product.name !== typed.name) fields.push('name')
      if ((product.code ?? null) !== typed.code) fields.push('code')
      return altered(typed.recordId, fields)
    }
    case 'site': {
      const site = rows.sites?.get(typed.recordId)
      if (!site) return [`${typed.recordId}: site missing from database`]
      const fields: string[] = []
      if (site.name !== typed.name) fields.push('name')
      if (stableJson(site.meterRefs) !== typed.meterRefs) fields.push('meterRefs')
      return altered(typed.recordId, fields)
    }
    case 'alias': {
      const alias = rows.aliases?.get(typed.recordId)
      if (!alias) return [`${typed.recordId}: alias missing from database`]
      const fields: string[] = []
      if (alias.kind !== typed.aliasKind) fields.push('kind')
      if (alias.targetId !== typed.targetId) fields.push('targetId')
      if (alias.text !== typed.text) fields.push('text')
      if (alias.confirmedById !== typed.submittedById) fields.push('confirmedById')
      return altered(typed.recordId, fields)
    }
    case 'withdrawal': {
      const found =
        typed.target === 'event'
          ? rows.events.has(typed.recordId)
          : typed.target === 'fact'
            ? rows.facts.has(typed.recordId)
            : typed.target === 'product'
              ? Boolean(rows.products?.has(typed.recordId))
              : Boolean(rows.aliases?.has(typed.recordId))
      return found ? [] : [`${typed.recordId}: ${typed.target} missing from database`]
    }
    default:
      return [`${(typed as { recordId: string }).recordId}: unknown entry kind`]
  }
}
