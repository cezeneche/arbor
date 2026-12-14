// Refocus 4F.1, against a real Postgres: an impossible 10^30 kWh saved from a
// bill cannot pass quietly, and what the reading found travels to the record.
// Flags only: the figure itself is untouched.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '@/lib/layer2/serializable'
import { writeRecordWithAuditEntry } from '@/lib/layer2/record-writer'
import { runInsideChecks } from '../run-inside-checks'

const run = `${Date.now()}`
const entityId = `ent_in_${run}`
const userId = `usr_in_${run}`
const documentId = `doc_in_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Inside Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({
    data: { id: userId, email: `${run}@in.test`, name: 'Inside', entityId, role: 'ADMIN' },
  })
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: 'bill.pdf',
      fileType: 'application/pdf',
      documentType: 'ELECTRICITY_BILL',
      blobUrl: 'test://bill.pdf',
      submittedById: userId,
      status: 'ACCEPTED',
    },
  })
  await prisma.extractionJob.create({
    data: {
      documentId,
      status: 'COMPLETE',
      rawOutput: {
        checks: [
          {
            check: 'meter',
            fieldName: 'total_consumption_kwh',
            severity: 'WARNING',
            message: 'The readings 1,104,320 to 1,152,570 give 48,250 kWh, but the bill says 58,250 kWh.',
          },
        ],
      },
    },
  })
  await runSerializable(tx =>
    writeRecordWithAuditEntry(tx, {
      entityId,
      domain: 'ENERGY',
      fieldName: 'total_consumption_kwh',
      value: 3.6e30,
      unit: 'mj',
      originalValue: 1e30,
      originalUnit: 'kWh',
      periodStart: new Date('2026-03-01T00:00:00Z'),
      periodEnd: new Date('2026-03-31T00:00:00Z'),
      trustTier: 'B',
      extractionMethod: 'MANUAL_ENTRY',
      submittedById: userId,
      documentId,
    }),
  )
})

afterAll(async () => {
  await prisma.$disconnect()
})

test('10^30 kWh is flagged critical, the reading check travels, and a retry adds nothing', async () => {
  await runInsideChecks(documentId, new Date('2026-12-14T00:00:00Z'))
  await runInsideChecks(documentId, new Date('2026-12-14T00:00:00Z'))
  const record = await prisma.dataRecord.findFirstOrThrow({ where: { documentId } })
  const flags = await prisma.validationFlag.findMany({
    where: { dataRecordId: record.id },
    orderBy: { severity: 'asc' },
    select: { flagType: true, severity: true, message: true, assigneeId: true },
  })
  expect(flags).toHaveLength(2)
  expect(flags).toContainEqual(
    expect.objectContaining({
      severity: 'CRITICAL',
      flagType: 'INTERNAL_INCONSISTENCY',
      message: expect.stringMatching(/1e\+30 kWh/),
    }),
  )
  expect(flags).toContainEqual(
    expect.objectContaining({ severity: 'WARNING', message: expect.stringMatching(/readings/) }),
  )
  // Routed to someone, and the figure unchanged.
  expect(flags.every(f => f.assigneeId === userId)).toBe(true)
  expect(record.value).toBe(3.6e30)
})
