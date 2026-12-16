// Refocus 4E.9, against a real Postgres: a file uploaded again is noticed by its
// bytes, inside the same serializable write that counts the upload allowance.
//
// Done when: the same bytes twice are caught before reading (free test set case
// 33 is case 06 again); two different bills are not; two uploads at once cannot
// both slip past the check; another organisation's copy is never compared.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '@/lib/prisma'
import { createDocumentWithinQuota, RepeatedFile } from '@/lib/document-quota'
import { sha256Hex } from '@/lib/upload/content-hash'

const run = `${Date.now()}`
const entityId = `ent_rep_${run}`
const otherEntityId = `ent_rep2_${run}`
const userId = `usr_rep_${run}`

const INPUTS = join(process.cwd(), 'eval', 'arbor_messy', 'inputs')
const input = (name: string) => readFileSync(join(INPUTS, name))

beforeAll(async () => {
  for (const id of [entityId, otherEntityId]) {
    await prisma.entity.create({
      data: { id, legalName: `Repeat ${id}`, country: 'GB', sector: 'manufacturing' },
    })
  }
  await prisma.user.create({ data: { id: userId, email: `${run}@rep.test`, name: 'Repeat Test' } })
})

afterAll(async () => {
  await prisma.$disconnect()
})

const upload = (entity: string, fileName: string, bytes: Uint8Array, allowRepeat = false) =>
  createDocumentWithinQuota(
    {
      entityId: entity,
      fileName,
      fileType: 'application/pdf',
      documentType: 'OTHER',
      blobUrl: `${entity}/${fileName}`,
      submittedById: userId,
      status: 'PENDING',
    },
    {},
    { contentHash: sha256Hex(bytes), allowRepeat },
  )

test('case 33 is case 06 again, and is caught before it is read', async () => {
  const first = await upload(entityId, 'march.pdf', input('06_electricity_uk_dates.pdf'))
  expect(first.contentHash).toMatch(/^[0-9a-f]{64}$/)
  expect(first.repeatOf).toBeNull()

  const again = upload(entityId, 'march (1).pdf', input('33_duplicate_of_06.pdf'))
  await expect(again).rejects.toBeInstanceOf(RepeatedFile)
  await expect(again).rejects.toMatchObject({ earlier: { id: first.id, fileName: 'march.pdf' } })
  // Nothing was kept.
  expect(await prisma.document.count({ where: { entityId, fileName: 'march (1).pdf' } })).toBe(0)

  const kept = await upload(entityId, 'march (1).pdf', input('33_duplicate_of_06.pdf'), true)
  expect(kept.repeatOf).toBe(first.id)
})

test('two different bills are not repeats', async () => {
  await upload(entityId, 'bill-a.pdf', new TextEncoder().encode('%PDF-1.7 bill A'))
  const b = await upload(entityId, 'bill-b.pdf', new TextEncoder().encode('%PDF-1.7 bill B'))
  expect(b.repeatOf).toBeNull()
})

test("another organisation's copy is never compared", async () => {
  const bytes = new TextEncoder().encode('%PDF-1.7 shared supplier bill')
  await upload(entityId, 'shared.pdf', bytes)
  const theirs = await upload(otherEntityId, 'shared.pdf', bytes)
  expect(theirs.repeatOf).toBeNull()
})

test('two uploads of the same file at once: only one is kept without asking', async () => {
  const bytes = new TextEncoder().encode(`%PDF-1.7 at once ${run}`)
  const results = await Promise.allSettled([
    upload(entityId, 'once-1.pdf', bytes),
    upload(entityId, 'once-2.pdf', bytes),
  ])
  const kept = results.filter(r => r.status === 'fulfilled')
  expect(kept).toHaveLength(1)
  const refused = results.find(r => r.status === 'rejected') as PromiseRejectedResult
  expect(refused.reason).toBeInstanceOf(RepeatedFile)
})

test('a withdrawn copy is not a reason to ask', async () => {
  const bytes = new TextEncoder().encode(`%PDF-1.7 withdrawn ${run}`)
  const first = await upload(entityId, 'gone.pdf', bytes)
  await prisma.document.update({ where: { id: first.id }, data: { status: 'WITHDRAWN' } })
  const again = await upload(entityId, 'gone-again.pdf', bytes)
  expect(again.repeatOf).toBeNull()
})
