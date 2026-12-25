// Refocus 4H.11, against a real Postgres: the Overview's and the review list's
// queries run as written, and count what they say they count. A mistake here
// shows in production as "This screen hit a problem", so it is caught here.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'
// The Overview's loaders are server-only; this test is the server.
jest.mock('server-only', () => ({}), { virtual: true })

import { prisma } from '@/lib/prisma'
import { runSerializable } from '@/lib/layer2/serializable'
import { writeRecordWithAuditEntry } from '@/lib/layer2/record-writer'
import { writeFactWithAuditEntry } from '@/lib/layer2/typed-writer'
import { createParty, findOrCreateProduct } from '@/lib/parties/write'
import { loadReview } from '@/lib/review/load-review'
import { loadOverview } from '@/lib/layer3/overview-data'
import { MAY_REPEAT } from '@/lib/review/review-filter'

const run = `${Date.now()}`
const entityId = `ent_wq_${run}`
const userId = `usr_wq_${run}`
const doc = (n: string) => `doc_wq_${run}_${n}`
const NOW = new Date()
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000)

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Queries Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@wq.test`, name: 'WQ' } })
  const document = (id: string, status: 'ACCEPTED' | 'REVIEW_REQUIRED' | 'REJECTED', submittedAt: Date) =>
    prisma.document.create({
      data: {
        id,
        entityId,
        fileName: `${id}.pdf`,
        fileType: 'application/pdf',
        documentType: 'ELECTRICITY_BILL',
        blobUrl: `test://${id}`,
        submittedById: userId,
        status,
        submittedAt,
      },
    })
  // Uploaded three days ago and saved now: one figure read from it, and one fact.
  await document(doc('saved'), 'ACCEPTED', ago(3))
  await runSerializable(async tx => {
    await writeRecordWithAuditEntry(tx, {
      entityId,
      documentId: doc('saved'),
      domain: 'ENERGY',
      fieldName: 'total_consumption_kwh',
      value: 4320,
      unit: 'mj',
      originalValue: 1200,
      originalUnit: 'kWh',
      periodStart: new Date('2026-03-01T00:00:00Z'),
      periodEnd: new Date('2026-03-31T00:00:00Z'),
      trustTier: 'A',
      extractionMethod: 'DOCUMENT_AI',
      sourceText: 'Total used 1,200 kWh',
      confidenceScore: 0.95,
      submittedById: userId,
    })
    await createParty(tx, { ownerEntityId: entityId, name: 'Severn Valley Energy', userId })
    await findOrCreateProduct(tx, { ownerEntityId: entityId, name: 'Electricity', userId })
    await writeFactWithAuditEntry(tx, {
      entityId,
      documentId: doc('saved'),
      name: 'invoice_number',
      value: { type: 'IDENTIFIER', text: 'INV-1' },
      sourceText: 'Invoice INV-1',
      trustTier: 'A',
      extractionMethod: 'DOCUMENT_AI',
      submittedById: userId,
    })
  })
  // Waiting six days, for the same month: its figure may repeat the saved one.
  await document(doc('waiting'), 'REVIEW_REQUIRED', ago(6))
  await prisma.extractionJob.create({
    data: {
      documentId: doc('waiting'),
      status: 'COMPLETE',
      completedAt: ago(6),
      rawOutput: {},
      extractedFields: {
        create: [
          {
            fieldName: 'total_consumption_kwh',
            admissibility: 'COMPULSORY',
            rawValue: '1200',
            rawUnit: 'kWh',
            sourceText: 'Total used 1,200 kWh',
            confidenceScore: 0.9,
          },
          {
            fieldName: 'period_start',
            admissibility: 'COMPULSORY',
            rawValue: '2026-03-01',
            sourceText: '1 March 2026',
            confidenceScore: 0.9,
          },
          {
            fieldName: 'period_end',
            admissibility: 'COMPULSORY',
            rawValue: '2026-03-31',
            sourceText: '31 March 2026',
            confidenceScore: 0.9,
          },
        ],
      },
    },
  })
  await document(doc('unread'), 'REJECTED', ago(1))
})

afterAll(async () => {
  await prisma.$disconnect()
})

it('the review list finds the waiting document, and that its figure may repeat a saved one', async () => {
  const review = await loadReview(entityId)
  expect(review.entries).toEqual([
    expect.objectContaining({
      documentId: doc('waiting'),
      fileName: `${doc('waiting')}.pdf`,
      reasons: expect.arrayContaining([MAY_REPEAT]),
    }),
  ])
})

it('the Overview counts what is stored and what needs attention, all measured', async () => {
  const o = await loadOverview(entityId, userId, NOW)
  expect(o.totals).toEqual({ documentsStored: 3, figuresSaved: 1 })
  expect(o.attention.map(a => a.text)).toEqual([
    '1 document could not be read',
    '1 document may be a duplicate',
    '1 document waiting to be checked',
  ])
  expect(o.recent).toEqual({
    documentsSaved: 1,
    valuesRead: 2,
    uploadToSaved: '3 days',
    oldestWaiting: '6 days',
  })
})

// The business picture (owner, 25 December 2026): found, compared, covered, shared.
it('the Overview gives the business picture from what is stored', async () => {
  const o = await loadOverview(entityId, userId, NOW)
  expect(o.found).toEqual({ suppliers: 1, products: 1 })
  expect(o.comparison).toEqual({
    documentsSaved: { now: 1, change: '+1' },
    valuesRead: { now: 2, change: '+2' },
    uploadToSaved: { now: '3 days', before: null },
  })
  expect(o.trust).toEqual([{ label: 'Verified', tier: 'A', share: '100%' }])
  expect(o.coverage).toEqual([expect.objectContaining({ domain: 'ENERGY', figures: 1 })])
  expect(o.sharing).toEqual({ links: 0, organisations: 0 })
  expect(o.latest.map(d => d.id).sort()).toEqual([doc('saved'), doc('unread'), doc('waiting')].sort())
})
