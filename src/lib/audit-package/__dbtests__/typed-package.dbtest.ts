// Refocus 4G.1, against a real Postgres: an audit package carries the typed
// records saved with its figures, each one in the audit chain, and verifies.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '@/lib/layer2/serializable'
import { writeConfirmation } from '@/lib/layer2/confirm/write'
import { parseLineItems, planLineItems } from '@/lib/layer2/confirm/lines'
import { factsFromConfirmed } from '@/lib/layer2/confirm/facts'
import { assembleAuditPackage } from '../assemble'
import { verifySubmittedPackage } from '../verify-submitted'

const run = `${Date.now()}`
const entityId = `ent_ap_${run}`
const userId = `usr_ap_${run}`
const documentId = `doc_ap_${run}`
const day = { start: new Date('2026-03-18T00:00:00Z'), end: new Date('2026-03-18T00:00:00Z') }

beforeAll(async () => {
  await prisma.entity.create({
    data: { id: entityId, legalName: 'Package Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({
    data: { id: userId, email: `${run}@ap.test`, name: 'AP', entityId, role: 'ADMIN' },
  })
  await prisma.document.create({
    data: {
      id: documentId,
      entityId,
      fileName: 'dn.pdf',
      fileType: 'application/pdf',
      documentType: 'DELIVERY_NOTE',
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const lines = [{ description: 'Welded tube 60.3 x 3.6', quantity: '6.75', unit: 'MT' }]
  const planned = planLineItems({
    documentType: 'DELIVERY_NOTE',
    documentId,
    identity: 'dn:88213-B',
    lines: parseLineItems(JSON.stringify(lines)),
    readLines: parseLineItems(JSON.stringify(lines)),
    source: null,
    period: day,
    documentTier: 'B',
  })
  const { facts } = factsFromConfirmed({
    confirmed: new Map([['delivery_note_reference', '88213-B']]),
    extracted: new Map(),
    documentTier: 'B',
  })
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId,
      userId,
      documentType: 'DELIVERY_NOTE',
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
    }),
  )
})
afterAll(async () => {
  await prisma.$disconnect()
})

test('the package carries the line’s description and the note’s reference, chained, and verifies', async () => {
  const { package: pkg, merkleShadow } = await assembleAuditPackage({ entityId })
  expect(pkg.formatVersion).toBe(2)
  expect(pkg.dataRecords).toHaveLength(1)
  expect(pkg.facts!.map(f => [f.name, f.value]).sort()).toEqual([
    ['delivery_note_reference', '88213-B'],
    ['line_description', 'Welded tube 60.3 x 3.6'],
  ])
  expect(pkg.events!.length).toBeGreaterThanOrEqual(1)
  expect(merkleShadow.allLeavesInChain).toBe(true)
  expect(merkleShadow.agree).toBe(true)
  expect(verifySubmittedPackage(JSON.parse(JSON.stringify(pkg)))).toMatchObject({
    ok: true,
    contentsMatchHash: true,
  })
})
