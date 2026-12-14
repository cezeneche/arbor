// Refocus 4B.7, against a real Postgres.
//
// Done when: a 5,000-row file interrupted half-way finishes with exactly 5,000
// records. Rows are saved in batches, each its own transaction. A failure
// rolls its batch back; running the save again skips every row already saved.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { planSheetRows, writeSheetBatch, type PlannedRow } from '../sheet-save'
import { readSheets, sheetRowsFor } from '@/lib/sheets/read-sheet'
import { verifyChain, type ChainPayload } from '../audit-chain'

jest.setTimeout(600_000)

const run = `${Date.now()}`
const entityId = `ent_sb_${run}`
const userId = `usr_sb_${run}`
const documentId = `doc_sb_${run}`
const ROWS = 5_000
const BATCH = 200

let planned: PlannedRow[] = []

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Big Sheet Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@sb.test`, name: 'SB' } })
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: 'fuel-log.csv',
      fileType: 'text/csv',
      documentType: 'FUEL_RECEIPT',
      blobUrl: 'test://fuel-log.csv',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const lines = ['Date,Fuel,Qty']
  for (let i = 0; i < ROWS; i++) {
    const d = new Date(Date.UTC(2026, 0, 1) + i * 3_600_000).toISOString().slice(0, 10)
    lines.push(`${d},Diesel,${(i % 97) + 1}.${i % 10} L`)
  }
  const bytes = new TextEncoder().encode(lines.join('\n'))
  const read = readSheets(bytes, 'csv', 'FUEL_RECEIPT')
  if ('unreadable' in read) throw new Error(read.unreadable)
  const sheet = read.sheets[0]
  const rows = sheetRowsFor(bytes, 'csv', sheet.name, sheet.suggestion)
  if ('unreadable' in rows) throw new Error(rows.unreadable)
  const plan = planSheetRows({ documentType: 'FUEL_RECEIPT', documentId, sheet: sheet.name, rows: rows.rows })
  expect(plan.problems).toEqual([])
  planned = plan.planned
})

afterAll(async () => {
  await prisma.$disconnect()
})

async function saveAll(failAtBatch?: number) {
  for (let b = 0; b * BATCH < planned.length; b++) {
    const rows = planned.slice(b * BATCH, (b + 1) * BATCH)
    await runSerializable(
      async tx => {
        const written = await writeSheetBatch(tx, { entityId, documentId, userId, rows })
        // Half-way through, the job dies after its batch has written: the
        // transaction rolls the batch back.
        if (b === failAtBatch) throw new Error('killed half-way')
        return written
      },
      { timeoutMs: 120_000 },
    )
  }
}

const counts = async () => ({
  records: await prisma.dataRecord.count({ where: { documentId, isActive: true } }),
  events: await prisma.event.count({ where: { documentId, isActive: true } }),
})

it('plans all 5,000 rows', () => {
  expect(planned).toHaveLength(ROWS)
})

it('an interruption half-way leaves only whole batches saved', async () => {
  await expect(saveAll(12)).rejects.toThrow('killed half-way')
  expect(await counts()).toEqual({ records: 12 * BATCH, events: 12 * BATCH })
})

it('running the save again finishes with exactly 5,000 records, none twice', async () => {
  await saveAll()
  expect(await counts()).toEqual({ records: ROWS, events: ROWS })
  const identities = await prisma.event.groupBy({ by: ['identity'], where: { documentId }, _count: true })
  expect(identities.every(i => i._count === 1)).toBe(true)
})

it('running it a third time changes nothing', async () => {
  await saveAll()
  expect(await counts()).toEqual({ records: ROWS, events: ROWS })
})

it('keeps the audit chain whole and in order', async () => {
  const entries = await prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } })
  expect(entries.map(e => e.sequence)).toEqual(entries.map((_, i) => i + 1))
  expect(verifyChain(entries.map(e => ({ ...e, payload: e.payload as unknown as ChainPayload })))).toBe(true)
})
