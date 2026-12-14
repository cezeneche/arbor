// Refocus 4E.5, against a real Postgres. Done when: "everything from this
// supplier in March" returns all of that and only that.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { prepareFields } from '../confirm/prepare'
import { writeSheetBatch, planSheetRows } from '../sheet-save'
import { readSheets, sheetRowsFor } from '@/lib/sheets/read-sheet'
import { ownRecordsWhere } from '@/lib/layer3/own-records'
import { recordScopes } from '@/lib/layer3/record-scope'

const run = `${Date.now()}`
const entityId = `ent_fi_${run}`
const userId = `usr_fi_${run}`

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Find Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@fi.test`, name: 'FI' } })
})
afterAll(async () => {
  await prisma.$disconnect()
})

let n = 0
async function doc(fileType = 'application/pdf') {
  n += 1
  const id = `doc_fi_${run}_${n}`
  await prisma.document.create({
    data: {
      id,
      entityId,
      fileName: `f-${n}`,
      fileType,
      documentType: 'MATERIAL_INTAKE',
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  return id
}

/** A goods-in record from a supplier, saved as review saves it. */
async function intake(supplier: string, kg: string, day: string, supplierAction: 'new' | 'known') {
  const documentId = await doc()
  const prepared = prepareFields([
    {
      fieldName: 'quantity',
      confirmedValue: kg,
      confirmedUnit: 'kg',
      domain: 'MATERIALS',
      periodStart: `${day}T00:00:00.000Z`,
      periodEnd: `${day}T00:00:00.000Z`,
    },
  ])
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType: 'MATERIAL_INTAKE',
      cbamDocument: false,
      prepared,
      trustTier: 'A',
      onDuplicate: undefined,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      facts: [
        {
          name: 'supplier_name',
          value: { type: 'TEXT', text: supplier },
          sourceText: supplier,
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
        },
      ],
      period: null,
      supplier: { name: supplier, action: supplierAction },
    }),
  )
}

it('returns everything from Borusan in March, and only that', async () => {
  await intake('Borusan Mannesmann Boru', '4120', '2026-03-18', 'new')
  await intake('Borusan Mannesmann Boru', '6750', '2026-04-02', 'known')
  await intake('Icdas Celik', '18640', '2026-03-22', 'new')
  // A March delivery sheet with both suppliers on it.
  const csv = new TextEncoder().encode(
    'Date,Supplier,Material,Qty\n2026-03-25,BORUSAN MANNESMANN BORU SAN.,Tube,900 kg\n2026-03-26,Icdas Celik,Rebar,700 kg\n',
  )
  const read = readSheets(csv, 'csv', 'MATERIAL_INTAKE')
  if ('unreadable' in read) throw new Error(read.unreadable)
  const sheet = read.sheets[0]
  const rows = sheetRowsFor(csv, 'csv', sheet.name, sheet.suggestion)
  if ('unreadable' in rows) throw new Error(rows.unreadable)
  const sheetDoc = await doc('text/csv')
  const { planned } = planSheetRows({
    documentType: 'MATERIAL_INTAKE',
    documentId: sheetDoc,
    sheet: sheet.name,
    rows: rows.rows,
  })
  await runSerializable(tx => writeSheetBatch(tx, { entityId, documentId: sheetDoc, userId, rows: planned }))

  const borusan = await prisma.party.findFirstOrThrow({
    where: { ownerEntityId: entityId, name: 'Borusan Mannesmann Boru' },
  })
  const scopes = await recordScopes(prisma, entityId, { supplier: borusan.id })
  const found = await prisma.dataRecord.findMany({
    where: ownRecordsWhere(entityId, { from: '2026-03-01', to: '2026-03-31' }, scopes),
    select: { originalValue: true, trustTier: true },
  })
  expect(found.map(r => r.originalValue).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([900, 4120])
  // A trust label on every result: Verified for the document, Declared for the sheet.
  expect(found.map(r => r.trustTier).sort()).toEqual(['A', 'B'])
})

it('finds by reference and by product, from the organisation’s own facts only', async () => {
  const scopes = await recordScopes(prisma, entityId, { reference: 'no-such-ref' })
  expect(await prisma.dataRecord.count({ where: ownRecordsWhere(entityId, {}, scopes) })).toBe(0)
  const other = await recordScopes(prisma, entityId, { supplier: 'not-ours' })
  expect(await prisma.dataRecord.count({ where: ownRecordsWhere(entityId, {}, other) })).toBe(0)
})
