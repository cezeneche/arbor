// Refocus 4C.3, against a real Postgres (jest.db.config.ts; the `migrations`
// CI job runs it after applying every migration to an empty database).
//
// Done when: a forced failure at each step leaves nothing behind, and chains
// written before and after verify.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeRecordWithAuditEntry, type RecordInput } from '../record-writer'
import { writeEventGroup, withdrawTypedRecord, type GroupFact, type GroupRecord } from '../typed-writer'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_db_${run}`
const userId = `usr_db_${run}`
const documentId = `doc_db_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'DB Test Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@db.test`, name: 'DB Test' } })
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: 'deliveries.xlsx',
      fileType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      documentType: 'OTHER',
      blobUrl: 'test://deliveries.xlsx',
      submittedById: userId,
    },
  })
})

afterAll(async () => {
  await prisma.$disconnect()
})

const figure = (over: Partial<RecordInput> = {}): RecordInput => ({
  entityId,
  domain: 'ENERGY',
  fieldName: 'total_consumption_kwh',
  value: 100,
  unit: 'kwh',
  originalValue: 100,
  originalUnit: 'kwh',
  periodStart: new Date('2026-01-01T00:00:00Z'),
  periodEnd: new Date('2026-01-31T00:00:00Z'),
  trustTier: 'B',
  extractionMethod: 'MANUAL_ENTRY',
  submittedById: userId,
  ...over,
})

const facts: GroupFact[] = [
  {
    name: 'delivery_note_number',
    value: { type: 'IDENTIFIER', text: 'DN-1101' },
    sourceText: 'DN-1101',
    sourceRef: { sheet: 'Q1', cell: 'B7' },
    confidenceScore: 0.95,
    trustTier: 'A',
    extractionMethod: 'DOCUMENT_AI',
  },
  {
    name: 'invoice_total',
    value: { type: 'MONEY', amount: '1234.5', currency: 'EUR' },
    sourceText: 'EUR 1.234,50',
    trustTier: 'A',
    extractionMethod: 'DOCUMENT_AI',
  },
]

const records: GroupRecord[] = [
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
]

const group = (line: number) => ({
  event: {
    entityId,
    documentId,
    lineIndex: line,
    kind: 'DELIVERY_LINE' as const,
    identity: `delivery:DN-1101|line:${line}`,
    periodStart: new Date('2026-04-14T00:00:00Z'),
    periodEnd: new Date('2026-04-14T00:00:00Z'),
    sourceRef: { sheet: 'Q1', row: 7 + line },
    submittedById: userId,
  },
  facts,
  records,
})

async function counts() {
  const where = { entityId }
  const [events, facts, records, entries] = await Promise.all([
    prisma.event.count({ where }),
    prisma.fact.count({ where }),
    prisma.dataRecord.count({ where }),
    prisma.auditEntry.count({ where }),
  ])
  return { events, facts, records, entries }
}

/** The transaction, with the nth write (create or update, any table) failing. */
function failingAt(tx: Prisma.TransactionClient, n: number) {
  let writes = 0
  const wrap = <T extends object>(delegate: T): T =>
    new Proxy(delegate, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver)
        if (typeof value !== 'function' || !['create', 'update', 'updateMany'].includes(String(prop))) {
          return value
        }
        return (...args: unknown[]) => {
          writes += 1
          if (writes === n) throw new Error(`forced failure at write ${n}`)
          return (value as (...a: unknown[]) => unknown).apply(target, args)
        }
      },
    })
  return {
    event: wrap(tx.event),
    fact: wrap(tx.fact),
    dataRecord: wrap(tx.dataRecord),
    auditEntry: wrap(tx.auditEntry),
  } as unknown as Prisma.TransactionClient
}

async function chainProblems() {
  const [entries, recordRows, eventRows, factRows] = await Promise.all([
    prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } }),
    prisma.dataRecord.findMany({ where: { entityId } }),
    prisma.event.findMany({ where: { entityId } }),
    prisma.fact.findMany({ where: { entityId } }),
  ])
  const chain = entries.map(e => ({
    eventType: e.eventType,
    hash: e.hash,
    previousHash: e.previousHash,
    payload: e.payload as unknown as ChainPayload,
  }))
  const rows = {
    records: new Map(recordRows.map(r => [r.id, r])),
    events: new Map(eventRows.map(r => [r.id, r])),
    facts: new Map(factRows.map(r => [r.id, r])),
  }
  return {
    valid: verifyChain(chain),
    length: chain.length,
    tampered: chain.flatMap(e => chainEntryProblems(e.eventType, e.payload, rows)),
  }
}

it('writes a version 1 chain first, as before typed records', async () => {
  await runSerializable(tx => writeRecordWithAuditEntry(tx, figure()))
  await runSerializable(tx => writeRecordWithAuditEntry(tx, figure({ value: 120 })))
  expect(await chainProblems()).toEqual({ valid: true, length: 2, tampered: [] })
})

it('writes an event with its facts and figures together', async () => {
  const before = await counts()
  const result = await runSerializable(tx => writeEventGroup(tx, group(0)))
  expect(await counts()).toEqual({
    events: before.events + 1,
    facts: before.facts + 2,
    records: before.records + 1,
    entries: before.entries + 4,
  })
  const money = await prisma.fact.findFirstOrThrow({
    where: { eventId: result.eventId, name: 'invoice_total' },
  })
  expect(money.valueAmount?.toFixed(4)).toBe('1234.5000')
  expect(money.currency).toBe('EUR')
  const record = await prisma.dataRecord.findUniqueOrThrow({ where: { id: result.recordIds[0] } })
  expect(record.eventId).toBe(result.eventId)
})

// One event, two facts, one figure: each is a create, an audit entry and a
// hash update, so 12 writes in all. Fail each one in turn.
it.each(Array.from({ length: 12 }, (_, i) => i + 1))(
  'a failure at write %i leaves nothing behind',
  async n => {
    const before = await counts()
    await expect(runSerializable(tx => writeEventGroup(failingAt(tx, n), group(100 + n)))).rejects.toThrow(
      `forced failure at write ${n}`,
    )
    expect(await counts()).toEqual(before)
  },
)

it('withdraws a fact and an event, deleting nothing', async () => {
  const { eventId, factIds } = await runSerializable(tx => writeEventGroup(tx, group(1)))
  await runSerializable(async tx => {
    for (const id of factIds) {
      await withdrawTypedRecord(tx, {
        target: 'fact',
        id,
        entityId,
        documentId,
        at: new Date(),
        byId: userId,
        reason: 'test withdrawal',
      })
    }
    await withdrawTypedRecord(tx, {
      target: 'event',
      id: eventId,
      entityId,
      documentId,
      at: new Date(),
      byId: userId,
      reason: 'test withdrawal',
    })
  })
  expect(await prisma.fact.count({ where: { id: { in: factIds }, isActive: false } })).toBe(2)
  expect(await prisma.event.count({ where: { id: eventId, isActive: false } })).toBe(1)
})

it('a version 1 record written after typed records still chains, and the whole chain verifies', async () => {
  await runSerializable(tx => writeRecordWithAuditEntry(tx, figure({ value: 130 })))
  const result = await chainProblems()
  expect(result.valid).toBe(true)
  expect(result.tampered).toEqual([])
  // 2 + 4 (group 0) + 4 (group 1) + 3 withdrawals + 1
  expect(result.length).toBe(14)
})

it('catches a fact edited underneath its entry', async () => {
  const fact = await prisma.fact.findFirstOrThrow({
    where: { entityId, name: 'invoice_total', isActive: true },
  })
  await prisma.fact.update({ where: { id: fact.id }, data: { valueAmount: '9999.0000' } })
  expect((await chainProblems()).tampered).toEqual([`${fact.id}: fields altered — value`])
})
