// Layer 3. One search box over an organisation's own data (refocus 4H.3).
// Read-only. A supplier, a product, a line item, a reference or a figure, each
// as a link to the records it covers on the records page.
import type { PrismaClient } from '@prisma/client'
import { fieldLabel, fieldMeaning } from './field-label'
import { PRODUCT_FACTS } from './record-scope'
import { trustLabelOf } from '@/lib/export/csv-formatter'

type Db = Pick<PrismaClient, 'party' | 'product' | 'fact' | 'dataRecord'>

export interface Found {
  label: string
  href: string
}
export interface DataSearch {
  suppliers: Found[]
  products: Found[]
  lines: Found[]
  references: Found[]
  figures: Found[]
}

const TAKE = 10
const REFERENCE_FACTS = [
  'invoice_number',
  'delivery_note_reference',
  'po_number',
  'purchase_order_reference',
  'receipt_or_invoice_number',
  'certificate_number',
  'declaration_reference',
  'record_reference',
  'bill_of_lading_number',
  'container_reference',
]

const day = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const amount = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 3 })

export async function searchData(db: Db, entityId: string, query: string): Promise<DataSearch> {
  const q = query.trim()
  const empty: DataSearch = { suppliers: [], products: [], lines: [], references: [], figures: [] }
  if (!q) return empty
  const contains = { contains: q, mode: 'insensitive' as const }

  const [parties, products, facts] = await Promise.all([
    db.party.findMany({
      where: { ownerEntityId: entityId, isActive: true, name: contains },
      orderBy: { name: 'asc' },
      take: TAKE,
      select: { id: true, name: true },
    }),
    db.product.findMany({
      where: { ownerEntityId: entityId, isActive: true, name: contains },
      orderBy: { name: 'asc' },
      take: TAKE,
      select: { id: true, name: true },
    }),
    db.fact.findMany({
      where: {
        entityId,
        isActive: true,
        name: { in: [...PRODUCT_FACTS, ...REFERENCE_FACTS] },
        valueText: contains,
      },
      take: 50,
      select: { name: true, valueText: true, eventId: true, documentId: true },
    }),
  ])

  // A line item opens its own figure.
  const lineFacts = facts.filter(f => PRODUCT_FACTS.includes(f.name) && f.eventId)
  // Figures by what they are: their plain name or meaning, then those of the lines found.
  const fieldWords = (name: string) => `${fieldLabel(name)} ${fieldMeaning(name) ?? ''}`.toLowerCase()
  const records = await db.dataRecord.findMany({
    where: {
      entityId,
      isActive: true,
      OR: [{ eventId: { in: lineFacts.map(f => f.eventId!) } }, { fieldName: { not: '' } }],
    },
    orderBy: { periodEnd: 'desc' },
    take: 500,
    select: {
      id: true,
      fieldName: true,
      originalValue: true,
      originalUnit: true,
      periodStart: true,
      periodEnd: true,
      eventId: true,
      trustTier: true,
    },
  })

  const lines: Found[] = []
  for (const f of lineFacts) {
    const r = records.find(x => x.eventId === f.eventId)
    if (r && !lines.some(l => l.href === `/records?record=${r.id}`)) {
      lines.push({ label: f.valueText ?? '', href: `/records?record=${r.id}` })
    }
  }
  const words = q.toLowerCase()
  const figures = records
    .filter(r => fieldWords(r.fieldName).includes(words))
    .slice(0, TAKE)
    .map(r => ({
      label: `${fieldLabel(r.fieldName)}: ${r.originalValue === null ? '' : amount(r.originalValue)}${r.originalUnit ? ` ${r.originalUnit}` : ''}, ${day(r.periodStart)} to ${day(r.periodEnd)} (${trustLabelOf(r.trustTier)})`,
      href: `/records?record=${r.id}`,
    }))
  const references = [
    ...new Set(facts.filter(f => REFERENCE_FACTS.includes(f.name)).map(f => f.valueText ?? '')),
  ]
    .filter(Boolean)
    .slice(0, TAKE)
    .map(v => ({ label: v, href: `/records?reference=${encodeURIComponent(v)}` }))

  return {
    suppliers: parties.map(p => ({ label: p.name, href: `/records?supplier=${p.id}` })),
    products: products.map(p => ({ label: p.name, href: `/records?product=${p.id}` })),
    lines: lines.slice(0, TAKE),
    references,
    figures,
  }
}
