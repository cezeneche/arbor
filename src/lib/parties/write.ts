// Layer 2 — an organisation's own suppliers and the names it has said are, or
// are not, them (refocus 4E.3). Each write is a link in the organisation's
// audit chain. Run inside runSerializable().
//
// The link between a document and a supplier is the alias: a person's
// decision that a name is that supplier. Certified events are never rewritten
// to point at one, so a match can be undone by withdrawing the alias, and
// nothing certified changes.
import type { Prisma } from '@prisma/client'
import { appendAuditEntry } from '@/lib/layer2/audit-append'
import {
  stableJson,
  type AliasAuditPayload,
  type PartyAuditPayload,
  type WithdrawalAuditPayload,
} from '@/lib/layer2/audit-chain'

type Tx = Pick<Prisma.TransactionClient, 'party' | 'alias' | 'auditEntry'>

export async function createParty(
  tx: Tx,
  p: { ownerEntityId: string; name: string; identifiers?: Record<string, string>; userId: string },
): Promise<string> {
  const name = p.name.trim()
  const identifiers = p.identifiers ?? {}
  const row = await tx.party.create({
    data: { ownerEntityId: p.ownerEntityId, name, identifiers, auditHash: '' },
    select: { id: true },
  })
  const payload: PartyAuditPayload = {
    v: 2,
    kind: 'party',
    recordId: row.id,
    entityId: p.ownerEntityId,
    name,
    identifiers: stableJson(identifiers),
    submittedAt: new Date().toISOString(),
    submittedById: p.userId,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: p.ownerEntityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.party.update({ where: { id: row.id }, data: { auditHash: hash } })
  return row.id
}

/** A person's decision: this name is (same) or is not (refused) this supplier. */
export async function recordAlias(
  tx: Tx,
  a: { ownerEntityId: string; partyId: string; text: string; same: boolean; userId: string },
): Promise<string> {
  const text = a.text.trim()
  const row = await tx.alias.create({
    data: {
      ownerEntityId: a.ownerEntityId,
      kind: 'PARTY',
      targetId: a.partyId,
      text,
      confirmedById: a.userId,
      isActive: a.same,
      auditHash: '',
    },
    select: { id: true },
  })
  const payload: AliasAuditPayload = {
    v: 2,
    kind: 'alias',
    recordId: row.id,
    entityId: a.ownerEntityId,
    aliasKind: 'PARTY',
    targetId: a.partyId,
    text,
    decision: a.same ? 'same' : 'not the same',
    submittedAt: new Date().toISOString(),
    submittedById: a.userId,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: a.ownerEntityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.alias.update({ where: { id: row.id }, data: { auditHash: hash } })
  return row.id
}

export class AliasNotFound extends Error {}

/**
 * Undoes a match: the name is no longer that supplier, and is never proposed
 * for it again. Its own chain entry; nothing deleted.
 */
export async function undoAlias(
  tx: Tx,
  u: { ownerEntityId: string; aliasId: string; userId: string },
): Promise<void> {
  const alias = await tx.alias.findFirst({
    where: { id: u.aliasId, ownerEntityId: u.ownerEntityId, isActive: true },
    select: { id: true },
  })
  if (!alias) throw new AliasNotFound()
  const payload: WithdrawalAuditPayload = {
    v: 2,
    kind: 'withdrawal',
    recordId: alias.id,
    entityId: u.ownerEntityId,
    target: 'alias',
    documentId: null,
    reason: 'The match was undone.',
    submittedAt: new Date().toISOString(),
    submittedById: u.userId,
  }
  await appendAuditEntry(tx, {
    entityId: u.ownerEntityId,
    recordId: alias.id,
    eventType: 'WITHDRAWN',
    payload,
  })
  await tx.alias.update({ where: { id: alias.id }, data: { isActive: false } })
}
