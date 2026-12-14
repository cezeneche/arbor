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
  type ProductAuditPayload,
  type SiteAuditPayload,
  type WithdrawalAuditPayload,
} from '@/lib/layer2/audit-chain'
import { normaliseRegistration } from '@/lib/entity-resolution/blocking'
import { partyNameKey } from './match'

type Tx = Pick<Prisma.TransactionClient, 'party' | 'product' | 'site' | 'alias' | 'auditEntry'>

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

/** A person's decision: this name is (same) or is not (refused) this supplier, product or site. */
export async function recordAlias(
  tx: Tx,
  a: {
    ownerEntityId: string
    partyId: string
    text: string
    same: boolean
    userId: string
    kind?: 'PARTY' | 'PRODUCT' | 'SITE'
  },
): Promise<string> {
  const text = a.text.trim()
  const kind = a.kind ?? 'PARTY'
  const row = await tx.alias.create({
    data: {
      ownerEntityId: a.ownerEntityId,
      kind,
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
    aliasKind: kind,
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

// ── Products and sites (refocus 4E.4) ────────────────────────────────────

async function createProduct(
  tx: Tx,
  p: { ownerEntityId: string; name: string; code?: string | null; userId: string },
): Promise<string> {
  const name = p.name.trim()
  const row = await tx.product.create({
    data: { ownerEntityId: p.ownerEntityId, name, code: p.code ?? null, auditHash: '' },
    select: { id: true },
  })
  const payload: ProductAuditPayload = {
    v: 2,
    kind: 'product',
    recordId: row.id,
    entityId: p.ownerEntityId,
    name,
    code: p.code ?? null,
    submittedAt: new Date().toISOString(),
    submittedById: p.userId,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: p.ownerEntityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.product.update({ where: { id: row.id }, data: { auditHash: hash } })
  return row.id
}

/**
 * The organisation's product by this name, or by a name a person joined to it;
 * otherwise a new one. Two different names are two products until a person
 * joins them: a product is never merged on its own.
 */
export async function findOrCreateProduct(
  tx: Tx,
  p: { ownerEntityId: string; name: string; userId: string },
): Promise<string> {
  const key = partyNameKey(p.name)
  const [products, aliases] = await Promise.all([
    tx.product.findMany({
      where: { ownerEntityId: p.ownerEntityId, isActive: true },
      select: { id: true, name: true },
    }),
    tx.alias.findMany({
      where: { ownerEntityId: p.ownerEntityId, kind: 'PRODUCT', isActive: true },
      select: { targetId: true, text: true },
    }),
  ])
  const known =
    products.find(x => partyNameKey(x.name) === key)?.id ??
    aliases.find(a => partyNameKey(a.text) === key)?.targetId
  return known ?? createProduct(tx, p)
}

/**
 * A person joins two products that are one: the second's name becomes an
 * alias of the first, and the second leaves the active set, with its own chain
 * entry. Nothing is deleted.
 */
export async function joinProducts(
  tx: Tx,
  j: { ownerEntityId: string; keepId: string; mergeId: string; userId: string },
): Promise<void> {
  if (j.keepId === j.mergeId) throw new ProductNotFound()
  const [keep, merge] = await Promise.all(
    [j.keepId, j.mergeId].map(id =>
      tx.product.findFirst({
        where: { id, ownerEntityId: j.ownerEntityId, isActive: true },
        select: { id: true, name: true },
      }),
    ),
  )
  if (!keep || !merge) throw new ProductNotFound()
  await recordAlias(tx, {
    ownerEntityId: j.ownerEntityId,
    partyId: keep.id,
    text: merge.name,
    same: true,
    userId: j.userId,
    kind: 'PRODUCT',
  })
  const payload: WithdrawalAuditPayload = {
    v: 2,
    kind: 'withdrawal',
    recordId: merge.id,
    entityId: j.ownerEntityId,
    target: 'product',
    documentId: null,
    reason: `Joined with ${keep.name}.`,
    submittedAt: new Date().toISOString(),
    submittedById: j.userId,
  }
  await appendAuditEntry(tx, {
    entityId: j.ownerEntityId,
    recordId: merge.id,
    eventType: 'WITHDRAWN',
    payload,
  })
  await tx.product.update({ where: { id: merge.id }, data: { isActive: false } })
}

export class ProductNotFound extends Error {}

/**
 * The site a meter belongs to, or a new one for it. A meter reference
 * identifies a site: two meters are two sites until a person says otherwise.
 */
export async function findOrCreateSite(
  tx: Tx,
  s: { ownerEntityId: string; meterRef: string; name: string | null; userId: string },
): Promise<string> {
  const meter = normaliseRegistration(s.meterRef)
  const sites = await tx.site.findMany({
    where: { ownerEntityId: s.ownerEntityId, isActive: true },
    select: { id: true, meterRefs: true },
  })
  const known = sites.find(x => x.meterRefs.includes(meter))
  if (known) return known.id
  const name = (s.name ?? '').trim() || s.meterRef.trim()
  const row = await tx.site.create({
    data: { ownerEntityId: s.ownerEntityId, name, meterRefs: [meter], auditHash: '' },
    select: { id: true },
  })
  const payload: SiteAuditPayload = {
    v: 2,
    kind: 'site',
    recordId: row.id,
    entityId: s.ownerEntityId,
    name,
    meterRefs: stableJson([meter]),
    submittedAt: new Date().toISOString(),
    submittedById: s.userId,
  }
  const { hash } = await appendAuditEntry(tx, {
    entityId: s.ownerEntityId,
    recordId: row.id,
    eventType: 'CREATED',
    payload,
  })
  await tx.site.update({ where: { id: row.id }, data: { auditHash: hash } })
  return row.id
}
