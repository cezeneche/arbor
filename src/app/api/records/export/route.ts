// Layer 3. An organisation downloads its own records (refocus 4A.2). Read-only.
//
// Always the signed-in organisation: nothing in the request can name another.
// Same filters as the Records screen. Read in batches until the last record, so
// a large set is never cut off. Trust labels travel in plain words on every row.

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-helpers'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import {
  formatFactsAsCSV,
  formatRecordsAsCSV,
  trustLabelOf,
  type ExportRecord,
} from '@/lib/export/csv-formatter'
import { typedRecordsGoingOut } from '@/lib/layer3/typed-out'
import { ownRecordsWhere } from '@/lib/layer3/own-records'
import { recordScopes } from '@/lib/layer3/record-scope'

const BATCH = 1000

const SELECT = {
  id: true,
  domain: true,
  fieldName: true,
  value: true,
  unit: true,
  trustTier: true,
  confidenceScore: true,
  periodStart: true,
  periodEnd: true,
  extractionMethod: true,
  documentId: true,
  eventId: true,
  submittedAt: true,
  sourceText: true,
  auditHash: true,
  originalValue: true,
  originalUnit: true,
} as const

export async function GET(req: NextRequest) {
  const { session, response } = await requireAuth()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string

  const q = req.nextUrl.searchParams
  const format = q.get('format') ?? 'csv'
  if (format !== 'csv' && format !== 'json') {
    return NextResponse.json({ error: 'Choose csv or json.', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  // The same filters as the Records screen, supplier, product, site and reference included (4E.5).
  const scopes = await recordScopes(prisma, entityId, {
    supplier: q.get('supplier'),
    product: q.get('product'),
    site: q.get('site'),
    reference: q.get('reference'),
  })
  const where = ownRecordsWhere(
    entityId,
    { domain: q.get('domain'), tier: q.get('tier'), from: q.get('from'), to: q.get('to') },
    scopes,
  )

  const records: ExportRecord[] = []
  let cursor: string | null = null
  for (;;) {
    const batch: ExportRecord[] = await prisma.dataRecord.findMany({
      where,
      select: SELECT,
      orderBy: { id: 'asc' },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    })
    records.push(...batch)
    if (batch.length < BATCH) break
    cursor = batch[batch.length - 1].id
  }

  // Typed facts and events (refocus 4G.1) go with the records they describe,
  // worked out from exactly these records.
  const typed = await typedRecordsGoingOut(
    prisma,
    records.map(r => ({ entityId, documentId: r.documentId, eventId: r.eventId ?? null })),
  )

  const day = new Date().toISOString().slice(0, 10)
  if (q.get('what') === 'facts') {
    return new NextResponse(formatFactsAsCSV(typed.facts), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="arbor-facts-${day}.csv"`,
      },
    })
  }
  if (format === 'json') {
    return NextResponse.json(
      {
        records: records.map(r => ({ ...r, trustLabel: trustLabelOf(r.trustTier) })),
        facts: typed.facts.map(f => ({ ...f, trustLabel: trustLabelOf(f.trustTier) })),
        events: typed.events,
      },
      { headers: { 'content-disposition': `attachment; filename="arbor-records-${day}.json"` } },
    )
  }
  return new NextResponse(formatRecordsAsCSV(records), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="arbor-records-${day}.csv"`,
    },
  })
}
