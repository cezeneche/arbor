// Layer 2  -  Audit Chain. Pure cryptographic functions.
// HMAC-SHA256 chain links each record to the previous one, ensuring tamper-evidence.
import { createHmac } from 'crypto'

export interface AuditPayload {
  recordId: string
  entityId: string
  domain: string
  fieldName: string
  value: number
  unit: string
  originalValue: number
  originalUnit: string
  periodStart: string
  periodEnd: string
  trustTier: string
  confidenceScore: number
  sourceText: string | null
  documentId: string | null
  extractionMethod: string
  submittedAt: string
  submittedById: string
}

/**
 * The exact bytes that get hashed.
 *
 * `JSON.stringify` serialises keys in insertion order, and the payload is stored
 * in a `Json` column, which Prisma maps to `jsonb` — and jsonb does not preserve
 * key order. So a payload written in declared order came back shortest-key-first
 * and hashed to something else entirely: every chain failed verification, on
 * every deployment, from the first record onwards.
 *
 * Rebuilding the object field by field makes the serialisation depend on this
 * schema rather than on however the object happened to arrive. The order below
 * is the declared order of AuditPayload, which is also the order every writer
 * constructs it in — so hashes written before this fix verify unchanged. Nothing
 * is re-hashed; re-hashing would recompute over whatever is in the table today,
 * which is exactly the tamper evidence the chain exists to provide.
 *
 * Adding a field to AuditPayload means adding it here, and that changes every
 * hash from that point on. `audit-chain.test.ts` pins the behaviour.
 */
function canonicalise(payload: AuditPayload, previousHash: string | null) {
  return {
    recordId: payload.recordId,
    entityId: payload.entityId,
    domain: payload.domain,
    fieldName: payload.fieldName,
    value: payload.value,
    unit: payload.unit,
    originalValue: payload.originalValue,
    originalUnit: payload.originalUnit,
    periodStart: payload.periodStart,
    periodEnd: payload.periodEnd,
    trustTier: payload.trustTier,
    confidenceScore: payload.confidenceScore,
    sourceText: payload.sourceText,
    documentId: payload.documentId,
    extractionMethod: payload.extractionMethod,
    submittedAt: payload.submittedAt,
    submittedById: payload.submittedById,
    previousHash: previousHash ?? 'GENESIS',
  }
}

// ── Version 2: typed records (refocus 4C.3) ────────────────────────────────
//
// docs/design/typed-records.md, section 2. New entries carry `v: 2` and a
// `kind`; each kind has its own fixed field list and order, below. Version 1
// (no `v`) is frozen: canonicalise() above never changes, so every chain written
// before version 2 verifies byte for byte. Adding a kind adds a list; changing
// a list would change hashes and is never done.

/** A measurement read from a line: version 1's fields plus the line's event. */
export interface RecordV2AuditPayload extends AuditPayload {
  v: 2
  kind: 'record'
  eventId: string
}

/** One line, row or period of a document. */
export interface EventAuditPayload {
  v: 2
  kind: 'event'
  recordId: string
  entityId: string
  documentId: string | null
  lineIndex: number | null
  eventKind: string
  identity: string
  periodStart: string | null
  periodEnd: string | null
  partyId: string | null
  productId: string | null
  siteId: string | null
  /** stableJson of the source place, so jsonb's key order cannot change it. */
  sourceRef: string | null
  submittedAt: string
  submittedById: string
}

/** One typed value. `value` is its canonical text: see factValueText(). */
export interface FactAuditPayload {
  v: 2
  kind: 'fact'
  recordId: string
  entityId: string
  documentId: string | null
  eventId: string | null
  name: string
  valueType: string
  value: string
  currency: string | null
  sourceText: string | null
  sourceRef: string | null
  trustTier: string
  confidenceScore: number
  extractionMethod: string
  submittedAt: string
  submittedById: string
}

/** An event or fact leaving the active set. submittedAt/ById are the withdrawal's. */
export interface WithdrawalAuditPayload {
  v: 2
  kind: 'withdrawal'
  recordId: string
  entityId: string
  target: 'event' | 'fact' | 'alias' | 'product'
  documentId: string | null
  reason: string
  submittedAt: string
  submittedById: string
}

/** A supplier, product or site one organisation knows (refocus 4E.3). */
export interface PartyAuditPayload {
  v: 2
  kind: 'party'
  recordId: string
  entityId: string
  name: string
  /** stableJson of the identifiers. */
  identifiers: string | null
  submittedAt: string
  submittedById: string
}

/** A product or material one organisation knows (refocus 4E.4). */
export interface ProductAuditPayload {
  v: 2
  kind: 'product'
  recordId: string
  entityId: string
  name: string
  code: string | null
  submittedAt: string
  submittedById: string
}

/** A site or meter point one organisation knows (refocus 4E.4). */
export interface SiteAuditPayload {
  v: 2
  kind: 'site'
  recordId: string
  entityId: string
  name: string
  /** stableJson of the meter references. */
  meterRefs: string | null
  submittedAt: string
  submittedById: string
}

/** A person's decision that a name is, or is not, one of the organisation's own. */
export interface AliasAuditPayload {
  v: 2
  kind: 'alias'
  recordId: string
  entityId: string
  aliasKind: string
  targetId: string
  text: string
  decision: 'same' | 'not the same'
  submittedAt: string
  submittedById: string
}

export type TypedAuditPayload =
  | RecordV2AuditPayload
  | EventAuditPayload
  | FactAuditPayload
  | PartyAuditPayload
  | ProductAuditPayload
  | SiteAuditPayload
  | AliasAuditPayload
  | WithdrawalAuditPayload

/** Anything that can be a link in the chain. */
export type ChainPayload = AuditPayload | TypedAuditPayload

/** The fixed field list of each version-2 kind, in hashing order. */
const V2_FIELDS: Record<TypedAuditPayload['kind'], readonly string[]> = {
  record: [
    'recordId',
    'entityId',
    'eventId',
    'domain',
    'fieldName',
    'value',
    'unit',
    'originalValue',
    'originalUnit',
    'periodStart',
    'periodEnd',
    'trustTier',
    'confidenceScore',
    'sourceText',
    'documentId',
    'extractionMethod',
    'submittedAt',
    'submittedById',
  ],
  event: [
    'recordId',
    'entityId',
    'documentId',
    'lineIndex',
    'eventKind',
    'identity',
    'periodStart',
    'periodEnd',
    'partyId',
    'productId',
    'siteId',
    'sourceRef',
    'submittedAt',
    'submittedById',
  ],
  fact: [
    'recordId',
    'entityId',
    'documentId',
    'eventId',
    'name',
    'valueType',
    'value',
    'currency',
    'sourceText',
    'sourceRef',
    'trustTier',
    'confidenceScore',
    'extractionMethod',
    'submittedAt',
    'submittedById',
  ],
  // Added with supplier matching (refocus 4E.3): new kinds, so no hash changes.
  party: ['recordId', 'entityId', 'name', 'identifiers', 'submittedAt', 'submittedById'],
  alias: [
    'recordId',
    'entityId',
    'aliasKind',
    'targetId',
    'text',
    'decision',
    'submittedAt',
    'submittedById',
  ],
  // Added with products and sites (refocus 4E.4).
  product: ['recordId', 'entityId', 'name', 'code', 'submittedAt', 'submittedById'],
  site: ['recordId', 'entityId', 'name', 'meterRefs', 'submittedAt', 'submittedById'],
  withdrawal: ['recordId', 'entityId', 'target', 'documentId', 'reason', 'submittedAt', 'submittedById'],
}

function isVersion2(payload: ChainPayload): payload is TypedAuditPayload {
  const v = (payload as { v?: unknown }).v
  if (v === undefined) return false
  if (v !== 2) throw new Error(`Unknown audit entry version: ${String(v)}`)
  return true
}

function canonicaliseV2(payload: TypedAuditPayload, previousHash: string | null) {
  const fields = V2_FIELDS[payload.kind]
  if (!fields) throw new Error(`Unknown audit entry kind: ${String(payload.kind)}`)
  const out: Record<string, unknown> = { v: 2, kind: payload.kind }
  for (const f of fields) {
    const value = (payload as unknown as Record<string, unknown>)[f]
    out[f] = value === undefined ? null : value
  }
  out.previousHash = previousHash ?? 'GENESIS'
  return out
}

export type FactValue =
  | { type: 'TEXT' | 'IDENTIFIER' | 'CODE'; text: string }
  | { type: 'DATE'; date: Date }
  /** A decimal string, never a float: money is stored exactly and never converted. */
  | { type: 'MONEY'; amount: string; currency: string }
  | { type: 'BOOLEAN'; value: boolean }

/** A fact's value as the text the chain entry holds: one spelling per value. */
export function factValueText(value: FactValue): string {
  switch (value.type) {
    case 'TEXT':
    case 'IDENTIFIER':
    case 'CODE':
      return value.text.trim()
    case 'DATE':
      return value.date.toISOString()
    case 'MONEY': {
      const negative = value.amount.startsWith('-')
      const [whole, fraction = ''] = value.amount.replace(/^-/, '').split('.')
      const digits = whole.replace(/^0+(?=\d)/, '')
      return `${negative ? '-' : ''}${digits}.${fraction.padEnd(4, '0')}`
    }
    case 'BOOLEAN':
      return value.value ? 'true' : 'false'
  }
}

/**
 * JSON with every object's keys sorted, at every depth, or null. For values
 * kept inside a payload (a source place, a party's identifiers) whose own key
 * order jsonb would otherwise change.
 */
export function stableJson(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort)
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v as object)
          .sort()
          .map(k => [k, sort((v as Record<string, unknown>)[k])]),
      )
    }
    return v
  }
  return JSON.stringify(sort(value))
}

export function computeRecordHash(payload: ChainPayload, previousHash: string | null): string {
  const secret = process.env.AUDIT_CHAIN_SECRET
  if (!secret) throw new Error('AUDIT_CHAIN_SECRET environment variable is not set')

  const canonical = isVersion2(payload)
    ? canonicaliseV2(payload, previousHash)
    : canonicalise(payload, previousHash)
  return createHmac('sha256', secret).update(JSON.stringify(canonical)).digest('hex')
}

export function verifyChain(
  entries: Array<{ hash: string; previousHash: string | null; payload: ChainPayload }>,
): boolean {
  for (let i = 0; i < entries.length; i++) {
    const expected = computeRecordHash(entries[i].payload, entries[i].previousHash)
    if (expected !== entries[i].hash) return false
    if (i > 0 && entries[i].previousHash !== entries[i - 1].hash) return false
  }
  return true
}
