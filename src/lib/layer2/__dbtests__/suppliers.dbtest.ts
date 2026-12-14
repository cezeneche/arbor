// Refocus 4E.3, against a real Postgres, through the confirm write.
// Done when: the four Borusan spellings propose one supplier; a wrong match
// refused once stays refused; any merge can be undone.
process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { prisma } from '@/lib/prisma'
import { runSerializable } from '../serializable'
import { writeConfirmation } from '../confirm/write'
import { proposeParty } from '@/lib/parties/match'
import { undoAlias } from '@/lib/parties/write'
import { verifyChain, type ChainPayload } from '../audit-chain'
import { chainEntryProblems } from '../audit-record-match'

const run = `${Date.now()}`
const entityId = `ent_su_${run}`
const otherEntityId = `ent_su2_${run}`
const userId = `usr_su_${run}`

beforeAll(async () => {
  for (const id of [entityId, otherEntityId]) {
    await prisma.entity.create({
      data: { id, legalName: `Buyer ${id}`, country: 'GB', sector: 'manufacturing' },
    })
  }
  await prisma.user.create({ data: { id: userId, email: `${run}@su.test`, name: 'SU' } })
})
afterAll(async () => {
  await prisma.$disconnect()
})

async function propose(owner: string, name: string) {
  const [parties, aliases] = await Promise.all([
    prisma.party.findMany({ where: { ownerEntityId: owner, isActive: true } }),
    prisma.alias.findMany({ where: { ownerEntityId: owner, kind: 'PARTY' } }),
  ])
  return proposeParty(
    { name },
    parties.map(p => ({ id: p.id, name: p.name, identifiers: p.identifiers as Record<string, string> })),
    aliases.map(a => ({ partyId: a.targetId, text: a.text, active: a.isActive })),
  )
}

let n = 0
/** Saves an invoice from `name`, as the confirm route does; `answer` is the person's, when asked. */
async function save(name: string, answer?: 'same' | 'different', owner = entityId) {
  const p = await propose(owner, name)
  if (p.how === 'name' && !answer) return 'asked' as const
  n += 1
  const documentId = `doc_su_${run}_${n}`
  await prisma.document.create({
    data: {
      id: documentId,
      entityId: owner,
      fileName: `inv-${n}.pdf`,
      fileType: 'application/pdf',
      documentType: 'SUPPLIER_INVOICE',
      blobUrl: 'test://x',
      submittedById: userId,
      status: 'REVIEW_REQUIRED',
    },
  })
  const supplier =
    p.how === 'name'
      ? { name, action: answer!, partyId: p.partyId }
      : { name, action: p.how === 'none' ? ('new' as const) : ('known' as const) }
  await runSerializable(tx =>
    writeConfirmation(tx, {
      documentId,
      entityId: owner,
      userId,
      documentType: 'SUPPLIER_INVOICE',
      cbamDocument: false,
      prepared: [],
      trustTier: 'B',
      onDuplicate: undefined,
      replacePriorIds: new Map(),
      cbamHandoff: null,
      facts: [],
      period: null,
      supplier,
    }),
  )
  return 'saved' as const
}

const SPELLINGS = [
  'Borusan Mannesmann Boru',
  'BORUSAN MANNESMANN BORU SAN.',
  'Borusan Mannesman',
  'Borusan Manesmann (Turkey)',
]

it('brings the four Borusan spellings to one supplier, asking a person about the look-alikes', async () => {
  expect(await save(SPELLINGS[0])).toBe('saved')
  expect(await save(SPELLINGS[1])).toBe('saved') // the same name, written differently: known
  expect(await save(SPELLINGS[2])).toBe('asked')
  expect(await save(SPELLINGS[2], 'same')).toBe('saved')
  expect(await save(SPELLINGS[3])).toBe('asked')
  expect(await save(SPELLINGS[3], 'same')).toBe('saved')
  const parties = await prisma.party.findMany({ where: { ownerEntityId: entityId } })
  expect(parties.map(p => p.name)).toEqual(['Borusan Mannesmann Boru'])
  for (const name of SPELLINGS)
    expect(await propose(entityId, name)).toMatchObject({ partyId: parties[0].id, sure: true })
})

it('keeps a wrong match refused once refused', async () => {
  expect(await save('Borusan Boru')).toBe('asked')
  expect(await save('Borusan Boru', 'different')).toBe('saved')
  const borusan = await prisma.party.findFirstOrThrow({
    where: { ownerEntityId: entityId, name: 'Borusan Mannesmann Boru' },
  })
  const proposal = await propose(entityId, 'Borusan Boru')
  expect(proposal).toMatchObject({ how: 'alias', sure: true })
  expect(proposal).not.toMatchObject({ partyId: borusan.id })
})

it('undoes a match: the name is no longer that supplier, and is not proposed for it again', async () => {
  const alias = await prisma.alias.findFirstOrThrow({
    where: { ownerEntityId: entityId, text: 'Borusan Mannesman', isActive: true },
  })
  await runSerializable(tx => undoAlias(tx, { ownerEntityId: entityId, aliasId: alias.id, userId }))
  expect(await propose(entityId, 'Borusan Mannesman')).toEqual({ how: 'none' })
})

it('keeps one organisation’s suppliers private from another', async () => {
  expect(await propose(otherEntityId, 'Borusan Mannesmann Boru')).toEqual({ how: 'none' })
  await expect(
    runSerializable(tx =>
      prisma.alias
        .findFirstOrThrow({ where: { ownerEntityId: entityId, isActive: true } })
        .then(a => undoAlias(tx, { ownerEntityId: otherEntityId, aliasId: a.id, userId })),
    ),
  ).rejects.toThrow()
})

it('leaves a chain that verifies, every entry matching its row', async () => {
  const [entries, records, events, facts, parties, aliases] = await Promise.all([
    prisma.auditEntry.findMany({ where: { entityId }, orderBy: { sequence: 'asc' } }),
    prisma.dataRecord.findMany({ where: { entityId } }),
    prisma.event.findMany({ where: { entityId } }),
    prisma.fact.findMany({ where: { entityId } }),
    prisma.party.findMany({ where: { ownerEntityId: entityId } }),
    prisma.alias.findMany({ where: { ownerEntityId: entityId } }),
  ])
  const chain = entries.map(e => ({ ...e, payload: e.payload as unknown as ChainPayload }))
  expect(verifyChain(chain)).toBe(true)
  const rows = {
    records: new Map(records.map(r => [r.id, r])),
    events: new Map(events.map(r => [r.id, r])),
    facts: new Map(facts.map(r => [r.id, r])),
    parties: new Map(parties.map(r => [r.id, r])),
    aliases: new Map(aliases.map(r => [r.id, r])),
  }
  expect(chain.flatMap(e => chainEntryProblems(e.eventType, e.payload, rows))).toEqual([])
})
