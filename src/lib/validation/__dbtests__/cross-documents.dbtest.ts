// Refocus 4F.2, against a real Postgres, through the confirm write: an invoice
// for more than its order asked for is flagged on both, in plain words, and
// saving again adds nothing. An invoice naming another order is not compared.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '@/lib/layer2/serializable'
import { writeConfirmation } from '@/lib/layer2/confirm/write'
import { parseLineItems, planLineItems } from '@/lib/layer2/confirm/lines'
import { factsFromConfirmed } from '@/lib/layer2/confirm/facts'
import { runCrossValidation } from '../cross-validation'

const run = `${Date.now()}`
const entityId = `ent_cx_${run}`
const userId = `usr_cx_${run}`
const day = { start: new Date('2026-03-28T00:00:00Z'), end: new Date('2026-03-28T00:00:00Z') }

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Cross Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({
    data: { id: userId, email: `${run}@cx.test`, name: 'CX', entityId, role: 'ADMIN' },
  })
})
afterAll(async () => {
  await prisma.$disconnect()
})

let n = 0
async function save(
  documentType: string,
  refs: Record<string, string>,
  lines: { description: string; quantity: string; unit: string }[],
) {
  n += 1
  const documentId = `doc_cx_${run}_${n}`
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: `${documentType.toLowerCase()}-${n}.pdf`,
      fileType: 'application/pdf',
      documentType: documentType as never,
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const confirmed = new Map(Object.entries(refs))
  const { facts } = factsFromConfirmed({ confirmed, extracted: new Map(), documentTier: 'B' })
  const planned = planLineItems({
    documentType,
    documentId,
    identity: `${documentType}:${n}`,
    lines: parseLineItems(JSON.stringify(lines)),
    readLines: parseLineItems(JSON.stringify(lines)),
    source: null,
    period: day,
    documentTier: 'B',
  })
  expect(planned.problems).toEqual([])
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType,
      cbamDocument: false,
      prepared: [],
      trustTier: 'B',
      onDuplicate: undefined,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      identity: null,
      facts,
      period: day,
      lines: planned.groups,
      products: lines.map(l => l.description),
    }),
  )
  return documentId
}

test('an invoice for more than its order asked for is flagged on both, once', async () => {
  const order = await save('PURCHASE_ORDER', { po_number: 'MPE-PO-5521' }, [
    { description: 'Bright steel bar 60mm EN8', quantity: '2.4', unit: 'tonnes' },
  ])
  const invoice = await save(
    'SUPPLIER_INVOICE',
    { invoice_number: 'BCB/10293', purchase_order_reference: 'MPE PO 5521' },
    [{ description: 'Bright steel bar 60mm EN8', quantity: '2,600', unit: 'kg' }],
  )
  const unrelated = await save(
    'SUPPLIER_INVOICE',
    { invoice_number: 'BCB/1', purchase_order_reference: 'MPE-PO-1' },
    [{ description: 'Bright steel bar 60mm EN8', quantity: '9,000', unit: 'kg' }],
  )

  const found = await runCrossValidation(entityId, invoice)
  expect(found).toEqual([
    expect.objectContaining({
      rule: 'ordered',
      documentAId: invoice,
      documentBId: order,
      passed: false,
      message:
        'Invoice BCB/10293 has 2,600 kg of Bright steel bar 60mm EN8, more than order MPE-PO-5521 asked for (2,400 kg).',
    }),
  ])
  await runCrossValidation(entityId, invoice)
  expect(await runCrossValidation(entityId, unrelated)).toEqual([])

  const flags = await prisma.validationFlag.findMany({
    where: { dataRecord: { entityId }, flagType: 'CROSS_DOC_DISCREPANCY' },
    select: { dataRecord: { select: { documentId: true } }, assigneeId: true },
  })
  expect(flags.map(f => f.dataRecord.documentId).sort()).toEqual([order, invoice].sort())
  expect(flags.every(f => f.assigneeId === userId)).toBe(true)
  expect(await prisma.crossValidationResult.count({ where: { entityId } })).toBe(1)
})
