import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { requireAuth } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { verifyChain } from '@/lib/layer2/audit-chain'
import type { ChainPayload } from '@/lib/layer2/audit-chain'
import { chainEntryProblems } from '@/lib/layer2/audit-record-match'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ entityId: string }> }) {
  const { session, response } = await requireAuth()
  if (!session) return response!

  const sessionEntityId = getSessionUser(session).entityId as string
  const { entityId } = await params

  if (sessionEntityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)

  const [entries, records, events, facts, parties, aliases, products, sites] = await Promise.all([
    prisma.auditEntry.findMany({
      where: { entityId },
      orderBy: { sequence: 'asc' },
    }),
    prisma.dataRecord.findMany({
      where: { entityId },
      select: {
        id: true,
        domain: true,
        fieldName: true,
        value: true,
        unit: true,
        originalValue: true,
        originalUnit: true,
        periodStart: true,
        periodEnd: true,
        trustTier: true,
        confidenceScore: true,
        sourceText: true,
        documentId: true,
        extractionMethod: true,
        submittedById: true,
        eventId: true,
      },
    }),
    prisma.event.findMany({
      where: { entityId },
      select: {
        id: true,
        documentId: true,
        lineIndex: true,
        kind: true,
        identity: true,
        periodStart: true,
        periodEnd: true,
        partyId: true,
        productId: true,
        siteId: true,
        sourceRef: true,
        submittedById: true,
      },
    }),
    prisma.fact.findMany({
      where: { entityId },
      select: {
        id: true,
        documentId: true,
        eventId: true,
        name: true,
        valueType: true,
        valueText: true,
        valueDate: true,
        valueAmount: true,
        currency: true,
        valueBoolean: true,
        sourceText: true,
        sourceRef: true,
        trustTier: true,
        confidenceScore: true,
        extractionMethod: true,
        submittedById: true,
      },
    }),
    prisma.party.findMany({
      where: { ownerEntityId: entityId },
      select: { id: true, name: true, identifiers: true },
    }),
    prisma.alias.findMany({
      where: { ownerEntityId: entityId },
      select: { id: true, kind: true, targetId: true, text: true, confirmedById: true },
    }),
    prisma.product.findMany({
      where: { ownerEntityId: entityId },
      select: { id: true, name: true, code: true },
    }),
    prisma.site.findMany({
      where: { ownerEntityId: entityId },
      select: { id: true, name: true, meterRefs: true },
    }),
  ])

  const rows = {
    parties: new Map(parties.map(p => [p.id, p])),
    aliases: new Map(aliases.map(a => [a.id, a])),
    products: new Map(products.map(p => [p.id, p])),
    sites: new Map(sites.map(s => [s.id, s])),
    records: new Map(records.map(r => [r.id, r])),
    events: new Map(events.map(e => [e.id, e])),
    facts: new Map(facts.map(f => [f.id, f])),
  }

  const chainEntries = entries.map(e => ({
    eventType: e.eventType,
    hash: e.hash,
    previousHash: e.previousHash,
    payload: e.payload as unknown as ChainPayload,
  }))

  const chainValid = verifyChain(chainEntries)

  // Cross-check each entry against the live row it names: a record, an event
  // or a fact. Synthetic entries (see isSyntheticRecordId) name no row.
  const tampered = chainEntries.flatMap(entry => chainEntryProblems(entry.eventType, entry.payload, rows))

  const verified = chainValid && tampered.length === 0

  return ok({
    verified,
    chainValid,
    recordTamperCount: tampered.length,
    tampered: tampered.length > 0 ? tampered : undefined,
    entryCount: entries.length,
  })
}
