// Layer 3. Which of an organisation's records a supplier, product, site or
// reference covers (refocus 4E.5). Read-only.
//
// A record's supplier, products, site and references are its document's
// facts. One named on the document as a whole covers all its records; one
// named on a spreadsheet row or a line covers only that row's records, so a
// spreadsheet with several suppliers gives each its own rows. Suppliers and
// products are matched by name, by any name a person confirmed for them, and
// never across organisations.
import type { Prisma, PrismaClient } from '@prisma/client'
import { normaliseRegistration } from '@/lib/entity-resolution/blocking'
import { partyNameKey } from '@/lib/parties/match'

export interface ScopedFact {
  documentId: string | null
  eventId: string | null
  /** Named on a row or a line, rather than on the document as a whole. */
  rowLevel: boolean
  name: string
  valueText: string | null
}

export interface Scope {
  documentIds: string[]
  eventIds: string[]
}

export function scopeOf(facts: readonly ScopedFact[], matches: (f: ScopedFact) => boolean): Scope {
  const documentIds = new Set<string>()
  const eventIds = new Set<string>()
  for (const f of facts) {
    if (!matches(f)) continue
    if (f.rowLevel && f.eventId) eventIds.add(f.eventId)
    else if (f.documentId) documentIds.add(f.documentId)
  }
  return { documentIds: [...documentIds], eventIds: [...eventIds] }
}

/** The narrowing for a record query; matches nothing when nothing matched. */
export function scopeWhere(scope: Scope): Prisma.DataRecordWhereInput {
  const or: Prisma.DataRecordWhereInput[] = []
  if (scope.documentIds.length) or.push({ documentId: { in: scope.documentIds } })
  if (scope.eventIds.length) or.push({ eventId: { in: scope.eventIds } })
  return or.length ? { OR: or } : { id: { in: [] } }
}

export const SUPPLIER_FACTS = [
  'supplier_name',
  'shipper_name',
  'carrier_name',
  'contractor_name',
  'operator_name',
]
export const PRODUCT_FACTS = ['line_description', 'material_type', 'product_name', 'product_type']

export interface FindParams {
  supplier?: string | null
  product?: string | null
  site?: string | null
  reference?: string | null
}

type Db = Pick<PrismaClient, 'fact' | 'party' | 'product' | 'site' | 'alias'>

async function factsNamed(db: Db, entityId: string, names: string[] | null, contains?: string) {
  const rows = await db.fact.findMany({
    where: {
      entityId,
      isActive: true,
      ...(names ? { name: { in: names } } : { valueType: 'IDENTIFIER' }),
      ...(contains ? { valueText: { contains, mode: 'insensitive' } } : {}),
    },
    select: {
      documentId: true,
      eventId: true,
      name: true,
      valueText: true,
      event: { select: { lineIndex: true } },
    },
  })
  return rows.map(r => ({ ...r, rowLevel: r.event?.lineIndex !== null && r.event?.lineIndex !== undefined }))
}

async function namesOf(
  db: Db,
  entityId: string,
  kind: 'PARTY' | 'PRODUCT',
  id: string,
  name: string | undefined,
) {
  if (!name) return new Set<string>()
  const aliases = await db.alias.findMany({
    where: { ownerEntityId: entityId, kind, targetId: id, isActive: true },
    select: { text: true },
  })
  return new Set([name, ...aliases.map(a => a.text)].map(partyNameKey))
}

/**
 * The narrowings the address bar asks for, one per filter, each limited to the
 * organisation's own suppliers, products and sites. Empty when none is asked.
 */
export async function recordScopes(
  db: Db,
  entityId: string,
  params: FindParams,
): Promise<Prisma.DataRecordWhereInput[]> {
  const scopes: Prisma.DataRecordWhereInput[] = []
  if (params.supplier) {
    const party = await db.party.findFirst({
      where: { id: params.supplier, ownerEntityId: entityId },
      select: { name: true },
    })
    const keys = await namesOf(db, entityId, 'PARTY', params.supplier, party?.name)
    const facts = await factsNamed(db, entityId, SUPPLIER_FACTS)
    scopes.push(scopeWhere(scopeOf(facts, f => keys.has(partyNameKey(f.valueText ?? '')))))
  }
  if (params.product) {
    const product = await db.product.findFirst({
      where: { id: params.product, ownerEntityId: entityId },
      select: { name: true },
    })
    const keys = await namesOf(db, entityId, 'PRODUCT', params.product, product?.name)
    const facts = await factsNamed(db, entityId, PRODUCT_FACTS)
    scopes.push(scopeWhere(scopeOf(facts, f => keys.has(partyNameKey(f.valueText ?? '')))))
  }
  if (params.site) {
    const site = await db.site.findFirst({
      where: { id: params.site, ownerEntityId: entityId },
      select: { meterRefs: true },
    })
    const meters = new Set(site?.meterRefs ?? [])
    const facts = await factsNamed(db, entityId, ['meter_reference'])
    scopes.push(scopeWhere(scopeOf(facts, f => meters.has(normaliseRegistration(f.valueText)))))
  }
  const reference = params.reference?.trim()
  if (reference) {
    const facts = await factsNamed(db, entityId, null, reference)
    scopes.push(scopeWhere(scopeOf(facts, () => true)))
  }
  return scopes
}
