// Refocus 4C.3: the chain proves its entries were not edited; these checks
// prove the event and fact rows were not edited underneath them, as
// auditPayloadMismatches does for records. A version-2 entry names an Event or
// a Fact, not a DataRecord, so before this the verify route reported every one
// as "record missing from database".

import { chainEntryProblems, type ChainRows } from '../audit-record-match'
import type {
  AuditPayload,
  EventAuditPayload,
  FactAuditPayload,
  RecordV2AuditPayload,
  WithdrawalAuditPayload,
} from '../audit-chain'

const eventRow = {
  id: 'evt_1',
  documentId: 'doc_1',
  lineIndex: 0,
  kind: 'DELIVERY_LINE',
  identity: 'delivery:DN-1|line:0',
  periodStart: new Date('2026-04-14T00:00:00Z'),
  periodEnd: new Date('2026-04-14T00:00:00Z'),
  partyId: null,
  productId: null,
  siteId: null,
  sourceRef: { sheet: 'Q1', cell: 'E7' },
  submittedById: 'usr_1',
}
const eventEntry: EventAuditPayload = {
  v: 2,
  kind: 'event',
  recordId: 'evt_1',
  entityId: 'ent_1',
  documentId: 'doc_1',
  lineIndex: 0,
  eventKind: 'DELIVERY_LINE',
  identity: 'delivery:DN-1|line:0',
  periodStart: '2026-04-14T00:00:00.000Z',
  periodEnd: '2026-04-14T00:00:00.000Z',
  partyId: null,
  productId: null,
  siteId: null,
  sourceRef: '{"cell":"E7","sheet":"Q1"}',
  submittedAt: '2026-04-15T00:00:00.000Z',
  submittedById: 'usr_1',
}

const factRow = {
  id: 'fct_1',
  documentId: 'doc_1',
  eventId: 'evt_1',
  name: 'invoice_total',
  valueType: 'MONEY',
  valueText: null,
  valueDate: null,
  // How Prisma returns a Decimal column: an object with toFixed.
  valueAmount: { toFixed: (n: number) => (1234.5).toFixed(n) },
  currency: 'EUR',
  valueBoolean: null,
  sourceText: 'Total EUR 1.234,50',
  sourceRef: null,
  trustTier: 'A',
  confidenceScore: 0.95,
  extractionMethod: 'DOCUMENT_AI',
  submittedById: 'usr_1',
}
const factEntry: FactAuditPayload = {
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
  submittedAt: '2026-04-15T00:00:00.000Z',
  submittedById: 'usr_1',
}

const recordRow = {
  id: 'rec_1',
  domain: 'MATERIALS',
  fieldName: 'net_mass_kg',
  value: 4120,
  unit: 'kg',
  originalValue: 4120,
  originalUnit: 'kg',
  periodStart: new Date('2026-04-14T00:00:00Z'),
  periodEnd: new Date('2026-04-14T00:00:00Z'),
  trustTier: 'A',
  confidenceScore: 0.92,
  sourceText: '4 120 kg',
  documentId: 'doc_1',
  extractionMethod: 'DOCUMENT_AI',
  submittedById: 'usr_1',
  eventId: 'evt_1' as string | null,
}
const v1Entry: AuditPayload = {
  recordId: 'rec_1',
  entityId: 'ent_1',
  domain: 'MATERIALS',
  fieldName: 'net_mass_kg',
  value: 4120,
  unit: 'kg',
  originalValue: 4120,
  originalUnit: 'kg',
  periodStart: '2026-04-14T00:00:00.000Z',
  periodEnd: '2026-04-14T00:00:00.000Z',
  trustTier: 'A',
  confidenceScore: 0.92,
  sourceText: '4 120 kg',
  documentId: 'doc_1',
  extractionMethod: 'DOCUMENT_AI',
  submittedAt: '2026-04-15T00:00:00.000Z',
  submittedById: 'usr_1',
}
const recordEntry: RecordV2AuditPayload = { ...v1Entry, v: 2, kind: 'record', eventId: 'evt_1' }

const withdrawalEntry: WithdrawalAuditPayload = {
  v: 2,
  kind: 'withdrawal',
  recordId: 'fct_1',
  entityId: 'ent_1',
  target: 'fact',
  documentId: 'doc_1',
  reason: 'The document was withdrawn.',
  submittedAt: '2026-05-01T00:00:00.000Z',
  submittedById: 'usr_2',
}

function rows(over: Partial<{ event: object; fact: object; record: object }> = {}): ChainRows {
  return {
    records: new Map([['rec_1', { ...recordRow, ...over.record }]]),
    events: new Map([['evt_1', { ...eventRow, ...over.event }]]),
    facts: new Map([['fct_1', { ...factRow, ...over.fact }]]),
  } as ChainRows
}

describe('chainEntryProblems', () => {
  it.each([
    ['an event', eventEntry],
    ['a fact', factEntry],
    ['a record with an event', recordEntry],
    ['a withdrawal', withdrawalEntry],
    ['a version 1 record', { ...v1Entry }],
  ])('finds nothing wrong with %s that matches its row', (_, p) => {
    const eventType = (p as { kind?: string }).kind === 'withdrawal' ? 'WITHDRAWN' : 'CREATED'
    const v1 = (p as { v?: number }).v === undefined
    expect(chainEntryProblems(eventType, p as never, rows(v1 ? { record: { eventId: null } } : {}))).toEqual(
      [],
    )
  })

  it('reports an event whose identity was changed under its entry', () => {
    expect(chainEntryProblems('CREATED', eventEntry, rows({ event: { identity: 'other' } }))).toEqual([
      'evt_1: fields altered — identity',
    ])
  })

  it('reports an event whose source place was changed, whatever its key order', () => {
    expect(
      chainEntryProblems('CREATED', eventEntry, rows({ event: { sourceRef: { cell: 'E7', sheet: 'Q1' } } })),
    ).toEqual([])
    expect(
      chainEntryProblems('CREATED', eventEntry, rows({ event: { sourceRef: { sheet: 'Q1', cell: 'E8' } } })),
    ).toEqual(['evt_1: fields altered — sourceRef'])
  })

  it('reports a fact whose amount, currency or tier was changed', () => {
    const changed = rows({
      fact: {
        valueAmount: { toFixed: (n: number) => (1234.6).toFixed(n) },
        currency: 'GBP',
        trustTier: 'B',
      },
    })
    expect(chainEntryProblems('CREATED', factEntry, changed)).toEqual([
      'fct_1: fields altered — value, currency, trustTier',
    ])
  })

  it('reports a figure moved to another event', () => {
    expect(chainEntryProblems('CREATED', recordEntry, rows({ record: { eventId: 'evt_2' } }))).toEqual([
      'rec_1: fields altered — eventId',
    ])
  })

  it('reports a version 1 record that was given an event afterwards', () => {
    expect(chainEntryProblems('CREATED', v1Entry, rows())).toEqual(['rec_1: fields altered — eventId'])
  })

  it('reports a row that is gone', () => {
    const empty: ChainRows = { records: new Map(), events: new Map(), facts: new Map() }
    expect(chainEntryProblems('CREATED', eventEntry, empty)).toEqual(['evt_1: event missing from database'])
    expect(chainEntryProblems('CREATED', factEntry, empty)).toEqual(['fct_1: fact missing from database'])
    expect(chainEntryProblems('WITHDRAWN', withdrawalEntry, empty)).toEqual([
      'fct_1: fact missing from database',
    ])
  })

  it('still skips synthetic version 1 entries that name no record', () => {
    const consent = { ...v1Entry, recordId: 'consent_terms_1' }
    expect(
      chainEntryProblems('CONSENT', consent, { records: new Map(), events: new Map(), facts: new Map() }),
    ).toEqual([])
  })
})
