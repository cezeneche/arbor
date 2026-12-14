// Refocus 4C.3: version-2 chain entries for typed records, without changing
// any existing hash (docs/design/typed-records.md, section 2).
//
// Version 1 is frozen. An entry with no `v` is hashed exactly as before: the two
// hashes pinned below were computed by the code as it stood before version 2
// existed (9 December 2026), and must never change. Version-2 entries carry
// `v: 2` and a `kind`, and each kind has its own fixed field list.

process.env.AUDIT_CHAIN_SECRET = 'test-secret-for-audit-chain'

import {
  computeRecordHash,
  verifyChain,
  stableJson,
  type AuditPayload,
  type ChainPayload,
  type EventAuditPayload,
  type FactAuditPayload,
  type RecordV2AuditPayload,
  type WithdrawalAuditPayload,
} from '../audit-chain'

const v1: AuditPayload = {
  recordId: 'rec_1',
  entityId: 'ent_1',
  domain: 'ENERGY',
  fieldName: 'total_consumption_kwh',
  value: 1284500,
  unit: 'mj',
  originalValue: 356805.55,
  originalUnit: 'kwh',
  periodStart: '2026-01-01T00:00:00.000Z',
  periodEnd: '2026-03-31T00:00:00.000Z',
  trustTier: 'A',
  confidenceScore: 0.97,
  sourceText: 'Total consumption 356,805.55 kWh',
  documentId: 'doc_1',
  extractionMethod: 'DOCUMENT_AI',
  submittedAt: '2026-04-02T09:15:00.000Z',
  submittedById: 'usr_1',
}

const event: EventAuditPayload = {
  v: 2,
  kind: 'event',
  recordId: 'evt_1',
  entityId: 'ent_1',
  documentId: 'doc_1',
  lineIndex: 0,
  eventKind: 'DELIVERY_LINE',
  identity: 'delivery:DN-1101|line:0',
  periodStart: '2026-04-14T00:00:00.000Z',
  periodEnd: '2026-04-14T00:00:00.000Z',
  partyId: null,
  productId: null,
  siteId: null,
  sourceRef: stableJson({ page: 1, box: [10, 20, 300, 40] }),
  submittedAt: '2026-04-15T09:00:00.000Z',
  submittedById: 'usr_1',
}

const fact: FactAuditPayload = {
  v: 2,
  kind: 'fact',
  recordId: 'fct_1',
  entityId: 'ent_1',
  documentId: 'doc_1',
  eventId: 'evt_1',
  name: 'invoice_total',
  valueType: 'MONEY',
  value: '1234.5000',
  currency: 'EUR',
  sourceText: 'Total EUR 1.234,50',
  sourceRef: null,
  trustTier: 'A',
  confidenceScore: 0.95,
  extractionMethod: 'DOCUMENT_AI',
  submittedAt: '2026-04-15T09:00:00.000Z',
  submittedById: 'usr_1',
}

const recordV2: RecordV2AuditPayload = { ...v1, v: 2, kind: 'record', eventId: 'evt_1' }

const withdrawal: WithdrawalAuditPayload = {
  v: 2,
  kind: 'withdrawal',
  recordId: 'fct_1',
  entityId: 'ent_1',
  target: 'fact',
  documentId: 'doc_1',
  reason: 'The document was withdrawn.',
  submittedAt: '2026-05-01T09:00:00.000Z',
  submittedById: 'usr_2',
}

/** Postgres's jsonb hands keys back shortest first, then bytewise. */
function reordered<T extends object>(p: T): T {
  const keys = Object.keys(p).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  return Object.fromEntries(keys.map(k => [k, (p as Record<string, unknown>)[k]])) as T
}

describe('version 1 is frozen', () => {
  it('hashes an entry with no version exactly as before version 2 existed', () => {
    expect(computeRecordHash(v1, null)).toBe(
      '0fb580cf494cefb6a289b8afb8a674a223073f600eacf6767b26552580a9f30e',
    )
    expect(computeRecordHash(v1, 'abc')).toBe(
      '774e02818ea13b91de462a2f7e461dba1e4f9fd61b18c6645177f5d22a090f1d',
    )
  })
})

describe('version 2', () => {
  it.each([
    ['event', event],
    ['fact', fact],
    ['record', recordV2],
    ['withdrawal', withdrawal],
  ] as [string, ChainPayload][])('a %s entry survives the round trip through jsonb', (_, p) => {
    expect(computeRecordHash(reordered(p), 'prev')).toBe(computeRecordHash(p, 'prev'))
  })

  it('a record with an event never hashes like the same record without one', () => {
    expect(computeRecordHash(recordV2, null)).not.toBe(computeRecordHash(v1, null))
  })

  it.each([
    ['event', event, { identity: 'delivery:DN-1101|line:1' }],
    ['event', event, { sourceRef: stableJson({ page: 2 }) }],
    ['fact', fact, { value: '1234.5001' }],
    ['fact', fact, { currency: 'GBP' }],
    ['fact', fact, { trustTier: 'B' }],
    ['record', recordV2, { eventId: 'evt_2' }],
    ['withdrawal', withdrawal, { target: 'event' }],
  ] as [string, ChainPayload, Record<string, unknown>][])(
    'a %s entry changes when any value changes (%j)',
    (_, p, change) => {
      expect(computeRecordHash({ ...p, ...change } as ChainPayload, null)).not.toBe(
        computeRecordHash(p, null),
      )
    },
  )

  it('does not hash fields outside the kind’s list', () => {
    const extra = { ...fact, injected: 'x' } as unknown as ChainPayload
    expect(computeRecordHash(extra, null)).toBe(computeRecordHash(fact, null))
  })

  it('refuses a version or kind it does not know, rather than hashing it as version 1', () => {
    expect(() => computeRecordHash({ ...fact, v: 3 } as unknown as ChainPayload, null)).toThrow()
    expect(() =>
      computeRecordHash({ ...fact, kind: 'no-such-kind' } as unknown as ChainPayload, null),
    ).toThrow()
  })
})

describe('a chain of both versions', () => {
  function chain(payloads: ChainPayload[]) {
    let previousHash: string | null = null
    return payloads.map(payload => {
      const hash = computeRecordHash(payload, previousHash)
      const entry = { hash, previousHash, payload }
      previousHash = hash
      return entry
    })
  }

  it('verifies version 1 entries followed by version 2 entries', () => {
    const entries = chain([v1, event, fact, recordV2, withdrawal])
    expect(verifyChain(entries)).toBe(true)
    expect(verifyChain(entries.map(e => ({ ...e, payload: reordered(e.payload) })))).toBe(true)
  })

  it('still catches an edited version 2 entry', () => {
    const entries = chain([v1, event, fact])
    entries[2] = { ...entries[2], payload: { ...fact, value: '9999.0000' } }
    expect(verifyChain(entries)).toBe(false)
  })
})

describe('stableJson', () => {
  it('writes nested keys in one order, whatever order they arrive in', () => {
    expect(stableJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } })).toBe(
      stableJson({ a: { c: null, d: [1, { y: 2, z: 1 }] }, b: 1 }),
    )
  })

  it('keeps null as null', () => {
    expect(stableJson(null)).toBeNull()
    expect(stableJson(undefined)).toBeNull()
  })
})
