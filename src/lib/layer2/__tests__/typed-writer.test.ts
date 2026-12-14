// Refocus 4C.3: an event, its typed facts and its figures are certified
// together, with an HMAC chain entry and a trust tier at write time.
//
// These tests use an in-memory transaction to check what is written and in
// what shape. That nothing is left behind when a step fails is proved against
// a real Postgres in CI (scripts/ci/check-typed-writes.ts), because only a real
// transaction can roll back.

process.env.AUDIT_CHAIN_SECRET = 'test-secret'

import {
  writeEventGroup,
  writeEventWithAuditEntry,
  writeFactWithAuditEntry,
  withdrawTypedRecord,
  factValueText,
  TypedRecordError,
  type EventInput,
  type FactInput,
} from '../typed-writer'
import { computeRecordHash, verifyChain, type ChainPayload } from '../audit-chain'

type Row = Record<string, unknown>

function fakeTx() {
  const rows = { event: [] as Row[], fact: [] as Row[], dataRecord: [] as Row[] }
  const audits: {
    recordId: string
    eventType: string
    payload: ChainPayload
    hash: string
    previousHash: string | null
    sequence: number
  }[] = []
  const table = (name: keyof typeof rows, prefix: string) => ({
    create: jest.fn(async ({ data }: { data: Row }) => {
      const id = `${prefix}${rows[name].length + 1}`
      rows[name].push({ id, ...data })
      return { id }
    }),
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Row }) => {
      const row = rows[name].find(r => r.id === where.id)!
      Object.assign(row, data)
      return row
    }),
  })
  return {
    rows,
    audits,
    event: table('event', 'evt_'),
    fact: table('fact', 'fct_'),
    dataRecord: table('dataRecord', 'rec_'),
    auditEntry: {
      findFirst: jest.fn(async () => {
        const last = audits[audits.length - 1]
        return last ? { hash: last.hash, sequence: last.sequence } : null
      }),
      create: jest.fn(async ({ data }: { data: (typeof audits)[number] }) => {
        audits.push(data)
        return {}
      }),
    },
  }
}

const event = (over: Partial<EventInput> = {}): EventInput => ({
  entityId: 'ent_1',
  documentId: 'doc_1',
  lineIndex: 0,
  kind: 'DELIVERY_LINE',
  identity: 'delivery:DN-1101|line:0',
  periodStart: new Date('2026-04-14T00:00:00Z'),
  periodEnd: new Date('2026-04-14T00:00:00Z'),
  sourceRef: { sheet: 'Deliveries Q1', cell: 'E7' },
  submittedById: 'usr_1',
  ...over,
})

const fact = (over: Partial<FactInput> = {}): FactInput => ({
  entityId: 'ent_1',
  documentId: 'doc_1',
  name: 'delivery_note_number',
  value: { type: 'IDENTIFIER', text: 'DN-1101' },
  sourceText: 'Delivery note DN-1101',
  confidenceScore: 0.95,
  trustTier: 'A',
  extractionMethod: 'DOCUMENT_AI',
  submittedById: 'usr_1',
  ...over,
})

describe('writeEventWithAuditEntry', () => {
  it('stores the event and puts a version-2 event entry on the chain with its hash', async () => {
    const tx = fakeTx()
    const { eventId, hash } = await writeEventWithAuditEntry(tx as never, event())
    expect(tx.audits).toHaveLength(1)
    expect(tx.audits[0]).toMatchObject({ recordId: eventId, eventType: 'CREATED' })
    expect(tx.audits[0].payload).toMatchObject({
      v: 2,
      kind: 'event',
      eventKind: 'DELIVERY_LINE',
      identity: 'delivery:DN-1101|line:0',
      sourceRef: '{"cell":"E7","sheet":"Deliveries Q1"}',
    })
    expect(tx.rows.event[0].auditHash).toBe(hash)
    expect(hash).toBe(computeRecordHash(tx.audits[0].payload, null))
  })

  it.each([
    ['an empty identity', { identity: '  ' }],
    [
      'a period that ends before it starts',
      { periodStart: new Date('2026-05-01'), periodEnd: new Date('2026-04-01') },
    ],
    ['a negative line', { lineIndex: -1 }],
  ])('refuses %s before writing anything', async (_, over) => {
    const tx = fakeTx()
    await expect(writeEventWithAuditEntry(tx as never, event(over))).rejects.toThrow(TypedRecordError)
    expect(tx.rows.event).toHaveLength(0)
    expect(tx.audits).toHaveLength(0)
  })
})

describe('writeFactWithAuditEntry', () => {
  it('stores each type in its own column, and its canonical text on the chain', async () => {
    const tx = fakeTx()
    await writeFactWithAuditEntry(tx as never, fact())
    await writeFactWithAuditEntry(
      tx as never,
      fact({ name: 'delivery_date', value: { type: 'DATE', date: new Date('2026-04-14T00:00:00Z') } }),
    )
    await writeFactWithAuditEntry(
      tx as never,
      fact({ name: 'invoice_total', value: { type: 'MONEY', amount: '1234.5', currency: 'EUR' } }),
    )
    await writeFactWithAuditEntry(
      tx as never,
      fact({ name: 'is_signed', value: { type: 'BOOLEAN', value: true } }),
    )
    expect(
      tx.rows.fact.map(r => [
        r.valueType,
        r.valueText,
        r.valueDate,
        r.valueAmount,
        r.currency,
        r.valueBoolean,
      ]),
    ).toEqual([
      ['IDENTIFIER', 'DN-1101', null, null, null, null],
      ['DATE', null, new Date('2026-04-14T00:00:00Z'), null, null, null],
      ['MONEY', null, null, '1234.5000', 'EUR', null],
      ['BOOLEAN', null, null, null, null, true],
    ])
    expect(tx.audits.map(a => (a.payload as { value: string }).value)).toEqual([
      'DN-1101',
      '2026-04-14T00:00:00.000Z',
      '1234.5000',
      'true',
    ])
  })

  it.each([
    ['Estimated, which nothing in typed records produces', { trustTier: 'C' as const }],
    ['Verified with no source text', { sourceText: null }],
    ['Verified with no document', { documentId: null }],
    ['Verified for a value a person typed in', { extractionMethod: 'MANUAL_ENTRY' as const }],
    ['a confidence above 1', { confidenceScore: 1.2 }],
    ['a name that is not a field name', { name: 'Invoice Total!' }],
    ['empty text', { value: { type: 'TEXT' as const, text: '   ' } }],
    ['money in a made-up currency', { value: { type: 'MONEY' as const, amount: '10', currency: 'euro' } }],
    [
      'money that is not a decimal',
      { value: { type: 'MONEY' as const, amount: '1,234.50', currency: 'EUR' } },
    ],
    [
      'money with more than four decimals',
      { value: { type: 'MONEY' as const, amount: '1.23456', currency: 'EUR' } },
    ],
    ['an invalid date', { value: { type: 'DATE' as const, date: new Date('not a date') } }],
  ])('refuses %s before writing anything', async (_, over) => {
    const tx = fakeTx()
    await expect(writeFactWithAuditEntry(tx as never, fact(over))).rejects.toThrow(TypedRecordError)
    expect(tx.rows.fact).toHaveLength(0)
    expect(tx.audits).toHaveLength(0)
  })

  it('stores a typed-in value as Declared', async () => {
    const tx = fakeTx()
    await writeFactWithAuditEntry(
      tx as never,
      fact({ trustTier: 'B', extractionMethod: 'MANUAL_ENTRY', sourceText: null }),
    )
    expect(tx.rows.fact[0]).toMatchObject({ trustTier: 'B', extractionMethod: 'MANUAL_ENTRY' })
  })
})

describe('factValueText', () => {
  it.each([
    [{ type: 'MONEY' as const, amount: '12', currency: 'GBP' }, '12.0000'],
    [{ type: 'MONEY' as const, amount: '-0.5', currency: 'GBP' }, '-0.5000'],
    [{ type: 'MONEY' as const, amount: '007.25', currency: 'GBP' }, '7.2500'],
    [{ type: 'BOOLEAN' as const, value: false }, 'false'],
    [{ type: 'CODE' as const, text: ' 73063077 ' }, '73063077'],
  ])('%j is written as %s', (value, text) => {
    expect(factValueText(value)).toBe(text)
  })
})

describe('writeEventGroup', () => {
  it('writes the event, then its facts and figures, all linked to it and to its document', async () => {
    const tx = fakeTx()
    const result = await writeEventGroup(tx as never, {
      event: event(),
      facts: [
        {
          name: 'delivery_note_number',
          value: { type: 'IDENTIFIER', text: 'DN-1101' },
          sourceText: 'DN-1101',
          confidenceScore: 0.95,
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
        },
        {
          name: 'cn_code',
          value: { type: 'CODE', text: '73063077' },
          sourceText: '7306 30 77',
          confidenceScore: 0.9,
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
        },
      ],
      records: [
        {
          domain: 'MATERIALS',
          fieldName: 'net_mass_kg',
          value: 4120,
          unit: 'kg',
          originalValue: 4120,
          originalUnit: 'kg',
          periodStart: new Date('2026-04-14T00:00:00Z'),
          periodEnd: new Date('2026-04-14T00:00:00Z'),
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
          sourceText: '4 120 kg',
          confidenceScore: 0.92,
        },
      ],
    })

    expect(result.factIds).toHaveLength(2)
    expect(result.recordIds).toHaveLength(1)
    for (const f of tx.rows.fact)
      expect(f).toMatchObject({
        eventId: result.eventId,
        documentId: 'doc_1',
        entityId: 'ent_1',
        submittedById: 'usr_1',
      })
    expect(tx.rows.dataRecord[0]).toMatchObject({ eventId: result.eventId, documentId: 'doc_1' })
    expect(tx.audits.map(a => (a.payload as { kind?: string }).kind)).toEqual([
      'event',
      'fact',
      'fact',
      'record',
    ])
    expect(tx.audits[3].payload).toMatchObject({ v: 2, kind: 'record', eventId: result.eventId })
    expect(verifyChain(tx.audits)).toBe(true)
  })

  it('checks every fact before writing anything, so a bad one leaves no event behind', async () => {
    const tx = fakeTx()
    await expect(
      writeEventGroup(tx as never, {
        event: event(),
        facts: [
          {
            name: 'ok_field',
            value: { type: 'TEXT', text: 'fine' },
            sourceText: 'fine',
            trustTier: 'A',
            extractionMethod: 'DOCUMENT_AI',
          },
          {
            name: 'bad_field',
            value: { type: 'TEXT', text: 'x' },
            sourceText: null,
            trustTier: 'A',
            extractionMethod: 'DOCUMENT_AI',
          },
        ],
        records: [],
      }),
    ).rejects.toThrow(TypedRecordError)
    expect(tx.rows.event).toHaveLength(0)
    expect(tx.audits).toHaveLength(0)
  })
})

describe('withdrawTypedRecord', () => {
  it('takes the fact out of the active set and says so on the chain, deleting nothing', async () => {
    const tx = fakeTx()
    const { factId } = await writeFactWithAuditEntry(tx as never, fact())
    await withdrawTypedRecord(tx as never, {
      target: 'fact',
      id: factId,
      entityId: 'ent_1',
      documentId: 'doc_1',
      at: new Date('2026-05-01T00:00:00Z'),
      byId: 'usr_2',
      reason: 'The document was withdrawn.',
    })
    expect(tx.rows.fact).toHaveLength(1)
    expect(tx.rows.fact[0].isActive).toBe(false)
    expect(tx.audits[1]).toMatchObject({ recordId: factId, eventType: 'WITHDRAWN' })
    expect(tx.audits[1].payload).toMatchObject({
      v: 2,
      kind: 'withdrawal',
      target: 'fact',
      submittedById: 'usr_2',
    })
    expect(verifyChain(tx.audits)).toBe(true)
  })
})
