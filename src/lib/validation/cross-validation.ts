// Checks between documents (refocus 4F.2), rebuilt on what Arbor stores:
// - line figures by product (each line is an event with its product, 4E.1/4E.4);
// - the references documents give each other (facts: an order number on an
//   invoice, a delivery note number on an intake record);
// - the periods bills cover.
// Only documents that name each other are compared, product by product and in
// the same unit, so monthly deliveries of one product are never set against
// each other. Validation only: results are flags, never figures.
//
// crossFindings is pure. runCrossValidation reads the database and raises flags.
import { prisma } from '@/lib/prisma'
import { stampFlagOwnership } from '@/lib/stewardship/route-flags'
import { partyNameKey } from '@/lib/parties/match'

export interface DocLine {
  recordId: string
  productId: string
  productName: string
  value: number
  unit: string
}
export interface DocFigure {
  recordId: string
  fieldName: string
  value: number
  unit: string
  periodStart: Date
  periodEnd: Date
}
export interface DocView {
  id: string
  type: string
  fileName: string
  /** Fact name → value as written. */
  refs: Record<string, string>
  lines: DocLine[]
  figures: DocFigure[]
}

export interface CrossFinding {
  rule: 'ordered' | 'delivered' | 'invoiced' | 'certificate' | 'freight'
  /** The side the rule is about (the invoice against its order, …). */
  documentAId: string
  documentBId: string
  fieldName: string
  valueA: number
  valueB: number
  tolerancePercent: number
  discrepancyPercent: number
  passed: boolean
  /** A's records, then B's: each gets the flag when they disagree. */
  recordIds: string[]
  recordAId: string
  recordBId: string
  message: string
}

const tokens = (ref: string) =>
  ref
    .split(/[,;/]|\s{2,}/)
    .map(t => t.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .filter(t => t.length >= 4)

/**
 * Two references are the same as written, whatever the spacing and punctuation:
 * "MPE-PO-5521" is "mpe po 5521", "DN 88213-B" is "88213-B" (a prefix of
 * letters only is dropped), and a list of containers holds one of them.
 */
export function sameReference(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  const whole = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const match = (x: string, y: string) => {
    if (x.length < 4 || y.length < 4) return false
    if (x === y) return true
    const [short, long] = x.length < y.length ? [x, y] : [y, x]
    return long.endsWith(short) && /^[A-Z]+$/.test(long.slice(0, long.length - short.length))
  }
  if (match(whole(a), whole(b))) return true
  return tokens(a).some(x => tokens(b).some(y => match(x, y)))
}

const NAME: Record<string, string> = {
  SUPPLIER_INVOICE: 'Invoice',
  DELIVERY_NOTE: 'Delivery note',
  MATERIAL_INTAKE: 'Intake record',
  PURCHASE_ORDER: 'Order',
  RENEWABLE_CERTIFICATE: 'Certificate',
  FREIGHT_INVOICE: 'Freight invoice',
  BILL_OF_LADING: 'Bill of lading',
}
const OWN_REF: Record<string, string> = {
  SUPPLIER_INVOICE: 'invoice_number',
  DELIVERY_NOTE: 'delivery_note_reference',
  PURCHASE_ORDER: 'po_number',
  RENEWABLE_CERTIFICATE: 'certificate_number',
  FREIGHT_INVOICE: 'invoice_number',
  BILL_OF_LADING: 'bill_of_lading_number',
}
const label = (d: DocView) => {
  const ref = d.refs[OWN_REF[d.type] ?? '']
  const name = NAME[d.type] ?? 'Document'
  return ref ? `${name} ${ref}` : d.type in OWN_REF ? `${name} ${d.fileName}` : name
}
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

const qty = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: 3 })
const onDay = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const percentOff = (a: number, b: number) => {
  const ref = Math.max(Math.abs(a), Math.abs(b))
  return ref === 0 ? 0 : (Math.abs(a - b) / ref) * 100
}

/** Documents that name each other, and how their lines must relate. */
const LINKS = [
  {
    rule: 'ordered' as const,
    from: ['SUPPLIER_INVOICE', 'DELIVERY_NOTE', 'MATERIAL_INTAKE'],
    ref: 'purchase_order_reference',
    to: 'PURCHASE_ORDER',
    toRef: 'po_number',
    ceiling: true,
    tolerancePercent: 5,
  },
  {
    rule: 'delivered' as const,
    from: ['MATERIAL_INTAKE'],
    ref: 'delivery_note_reference',
    to: 'DELIVERY_NOTE',
    toRef: 'delivery_note_reference',
    ceiling: false,
    tolerancePercent: 2,
  },
  {
    rule: 'invoiced' as const,
    from: ['MATERIAL_INTAKE'],
    ref: 'supplier_invoice_reference',
    to: 'SUPPLIER_INVOICE',
    toRef: 'invoice_number',
    ceiling: false,
    tolerancePercent: 2,
  },
]

function byProduct(lines: DocLine[]) {
  const out = new Map<string, { name: string; unit: string; value: number; recordIds: string[] }>()
  for (const l of lines) {
    const key = `${l.productId}\u0000${l.unit.toLowerCase()}`
    const g = out.get(key) ?? { name: l.productName, unit: l.unit, value: 0, recordIds: [] }
    g.value += l.value
    g.recordIds.push(l.recordId)
    out.set(key, g)
  }
  return out
}

function compareLines(a: DocView, b: DocView, link: (typeof LINKS)[number]): CrossFinding[] {
  const bs = byProduct(b.lines)
  const found: CrossFinding[] = []
  for (const [key, ga] of byProduct(a.lines)) {
    const gb = bs.get(key)
    if (!gb) continue
    const off = link.ceiling
      ? Math.max(0, ((ga.value - gb.value) / Math.max(gb.value, 1e-9)) * 100)
      : percentOff(ga.value, gb.value)
    const passed = off <= link.tolerancePercent
    const what = `${qty(ga.value)} ${ga.unit} of ${ga.name}`
    const theirs = `${qty(gb.value)} ${gb.unit}`
    const message =
      link.rule === 'ordered'
        ? `${label(a)} has ${what}, more than ${lower(label(b))} asked for (${theirs}).`
        : link.rule === 'delivered'
          ? `${label(a)} received ${what}, but ${lower(label(b))} says ${theirs}.`
          : `${label(a)} received ${what}, but ${lower(label(b))} bills ${theirs}.`
    found.push({
      rule: link.rule,
      documentAId: a.id,
      documentBId: b.id,
      // Readable in an audit package, and the same on every run.
      fieldName: `quantity: ${ga.name}`,
      valueA: ga.value,
      valueB: gb.value,
      tolerancePercent: link.tolerancePercent,
      discrepancyPercent: off,
      passed,
      recordIds: [...ga.recordIds, ...gb.recordIds],
      recordAId: ga.recordIds[0],
      recordBId: gb.recordIds[0],
      message: passed
        ? link.ceiling
          ? `${label(a)} is within ${lower(label(b))} for ${ga.name}.`
          : `${label(a)} and ${lower(label(b))} agree on ${ga.name}.`
        : message,
    })
  }
  return found
}

const DAY = 24 * 3600 * 1000
const days = (s: Date, e: Date) => Math.round((e.getTime() - s.getTime()) / DAY) + 1

/** A certificate's energy against the bills for its whole period, or nothing when they do not cover it. */
function certificateAgainstBills(cert: DocView, bills: DocView[]): CrossFinding[] {
  const c = cert.figures.find(f => f.fieldName === 'quantity_mwh' && f.unit.toLowerCase() === 'mj')
  if (!c) return []
  const inside = bills
    .flatMap(b => b.figures)
    .filter(
      f =>
        f.fieldName === 'total_consumption_kwh' &&
        f.unit.toLowerCase() === 'mj' &&
        f.periodStart >= c.periodStart &&
        f.periodEnd <= c.periodEnd,
    )
  const covered = new Set<number>()
  for (const f of inside) {
    for (let t = f.periodStart.getTime(); t <= f.periodEnd.getTime(); t += DAY)
      covered.add(Math.floor(t / DAY))
  }
  if (inside.length === 0 || covered.size < 0.95 * days(c.periodStart, c.periodEnd)) return []
  const used = inside.reduce((s, f) => s + f.value, 0)
  const passed = c.value <= used
  const kwh = (mj: number) => qty(Math.round(mj / 3.6))
  return [
    {
      rule: 'certificate',
      documentAId: cert.id,
      documentBId: bills.find(b => b.figures.includes(inside[0]))!.id,
      fieldName: 'quantity_mwh',
      valueA: c.value,
      valueB: used,
      tolerancePercent: 0,
      discrepancyPercent: passed ? 0 : ((c.value - used) / used) * 100,
      passed,
      recordIds: [c.recordId, ...inside.map(f => f.recordId)],
      recordAId: c.recordId,
      recordBId: inside[0].recordId,
      message: passed
        ? `${label(cert)} is within what the bills show was used.`
        : `${label(cert)} covers ${kwh(c.value)} kWh for ${onDay(c.periodStart)} to ${onDay(c.periodEnd)}, more than the ${kwh(used)} kWh the bills for that time show was used.`,
    },
  ]
}

/** The gross weight on a bill of lading cannot exceed the weight a freight invoice charged for. */
function freightAgainstLading(freight: DocView, lading: DocView): CrossFinding[] {
  if (!sameReference(freight.refs.container_reference, lading.refs.container_numbers)) return []
  const charged = freight.figures.find(
    f => f.fieldName === 'shipment_weight' && f.unit.toLowerCase() === 'kg',
  )
  const gross = lading.figures.find(f => f.fieldName === 'gross_weight' && f.unit.toLowerCase() === 'kg')
  if (!charged || !gross) return []
  const off = Math.max(0, ((gross.value - charged.value) / Math.max(charged.value, 1e-9)) * 100)
  const passed = off <= 2
  return [
    {
      rule: 'freight',
      documentAId: lading.id,
      documentBId: freight.id,
      fieldName: 'gross_weight',
      valueA: gross.value,
      valueB: charged.value,
      tolerancePercent: 2,
      discrepancyPercent: off,
      passed,
      recordIds: [gross.recordId, charged.recordId],
      recordAId: gross.recordId,
      recordBId: charged.recordId,
      message: passed
        ? `${label(lading)} and ${lower(label(freight))} agree on the weight.`
        : `${label(lading)} gives a gross weight of ${qty(gross.value)} kg, more than the ${qty(charged.value)} kg charged on ${lower(label(freight))}.`,
    },
  ]
}

/** What each rule compares, in plain words: every one has a test that fires (refocus 4F.2). */
export const CROSS_RULES: Record<CrossFinding['rule'], string> = {
  ordered:
    'An invoice, delivery note or intake record has no more of a product than the order it names asked for (5%).',
  delivered: 'An intake record agrees with the delivery note it names, product by product (2%).',
  invoiced: 'An intake record agrees with the invoice it names, product by product (2%).',
  certificate: 'Renewable certificates cover no more than the bills for their whole period show was used.',
  freight:
    'A bill of lading gross weight is no more than the weight charged on the freight invoice for its container (2%).',
}

/** Every comparison the newly saved document takes part in, passed or not. */
export function crossFindings(doc: DocView, others: readonly DocView[]): CrossFinding[] {
  const found: CrossFinding[] = []
  for (const link of LINKS) {
    if (link.from.includes(doc.type) && doc.refs[link.ref]) {
      for (const o of others) {
        if (o.type === link.to && sameReference(doc.refs[link.ref], o.refs[link.toRef]))
          found.push(...compareLines(doc, o, link))
      }
    }
    if (doc.type === link.to && doc.refs[link.toRef]) {
      for (const o of others) {
        if (link.from.includes(o.type) && sameReference(o.refs[link.ref], doc.refs[link.toRef]))
          found.push(...compareLines(o, doc, link))
      }
    }
  }
  if (doc.type === 'RENEWABLE_CERTIFICATE')
    found.push(
      ...certificateAgainstBills(
        doc,
        others.filter(o => o.type === 'ELECTRICITY_BILL'),
      ),
    )
  if (doc.type === 'ELECTRICITY_BILL') {
    const bills = [doc, ...others.filter(o => o.type === 'ELECTRICITY_BILL')]
    for (const cert of others.filter(o => o.type === 'RENEWABLE_CERTIFICATE'))
      found.push(...certificateAgainstBills(cert, bills))
  }
  if (doc.type === 'FREIGHT_INVOICE')
    for (const o of others.filter(o => o.type === 'BILL_OF_LADING'))
      found.push(...freightAgainstLading(doc, o))
  if (doc.type === 'BILL_OF_LADING')
    for (const o of others.filter(o => o.type === 'FREIGHT_INVOICE'))
      found.push(...freightAgainstLading(o, doc))
  return found
}

// ---- Reading and writing (Layer 1: reads the database, raises flags) ----

const LINE_FIELDS = ['quantity', 'quantity_ordered']
const REF_FACTS = [
  ...new Set([
    ...LINKS.flatMap(l => [l.ref, l.toRef]),
    ...Object.values(OWN_REF),
    'container_reference',
    'container_numbers',
  ]),
]

/** The organisation's product names, and the names a person joined to them, to product ids. */
async function productKeys(entityId: string) {
  const [products, aliases] = await Promise.all([
    prisma.product.findMany({
      where: { ownerEntityId: entityId, isActive: true },
      select: { id: true, name: true },
    }),
    prisma.alias.findMany({
      where: { ownerEntityId: entityId, kind: 'PRODUCT', isActive: true },
      select: { text: true, targetId: true },
    }),
  ])
  const keys = new Map<string, string>()
  for (const p of products) keys.set(partyNameKey(p.name), p.id)
  for (const a of aliases) keys.set(partyNameKey(a.text), a.targetId)
  return keys
}

async function loadViews(entityId: string, ids: string[]): Promise<DocView[]> {
  if (ids.length === 0) return []
  const [docs, facts, records, keys] = await Promise.all([
    prisma.document.findMany({
      where: { id: { in: ids }, entityId, status: 'ACCEPTED' },
      select: { id: true, documentType: true, fileName: true },
    }),
    prisma.fact.findMany({
      where: {
        documentId: { in: ids },
        entityId,
        isActive: true,
        name: { in: [...REF_FACTS, 'line_description'] },
      },
      select: { documentId: true, eventId: true, name: true, valueText: true },
    }),
    prisma.dataRecord.findMany({
      where: { documentId: { in: ids }, entityId, isActive: true },
      select: {
        id: true,
        documentId: true,
        eventId: true,
        fieldName: true,
        value: true,
        unit: true,
        periodStart: true,
        periodEnd: true,
      },
    }),
    productKeys(entityId),
  ])
  const describe = new Map(
    facts.filter(f => f.name === 'line_description' && f.eventId).map(f => [f.eventId!, f.valueText ?? '']),
  )
  return docs.map(d => {
    const refs: Record<string, string> = {}
    for (const f of facts) {
      if (f.documentId === d.id && f.name !== 'line_description' && f.valueText && !refs[f.name]) {
        refs[f.name] = f.valueText
      }
    }
    const own = records.filter(r => r.documentId === d.id)
    const lines: DocLine[] = own.flatMap(r => {
      if (!LINE_FIELDS.includes(r.fieldName) || !r.eventId) return []
      const name = describe.get(r.eventId)
      if (!name) return []
      const key = partyNameKey(name)
      return [
        {
          recordId: r.id,
          productId: keys.get(key) ?? `name:${key}`,
          productName: name,
          value: r.value,
          unit: r.unit,
        },
      ]
    })
    const figures: DocFigure[] = own
      .filter(r => !LINE_FIELDS.includes(r.fieldName))
      .map(r => ({
        recordId: r.id,
        fieldName: r.fieldName,
        value: r.value,
        unit: r.unit,
        periodStart: r.periodStart,
        periodEnd: r.periodEnd,
      }))
    return { id: d.id, type: d.documentType, fileName: d.fileName, refs, lines, figures }
  })
}

/** The saved documents that could be compared with this one: those it names, or that name it, and bills or certificates for its time. */
async function counterparts(entityId: string, doc: DocView): Promise<string[]> {
  const ids = new Set<string>()
  const ownRefs = Object.values(doc.refs)
  if (ownRefs.length > 0) {
    const named = await prisma.fact.findMany({
      where: { entityId, isActive: true, name: { in: REF_FACTS }, documentId: { not: doc.id } },
      select: { documentId: true, valueText: true },
    })
    for (const f of named) {
      if (f.documentId && ownRefs.some(r => sameReference(r, f.valueText ?? ''))) ids.add(f.documentId)
    }
  }
  const energy = doc.figures.filter(
    f => f.fieldName === 'quantity_mwh' || f.fieldName === 'total_consumption_kwh',
  )
  for (const f of energy) {
    const around = await prisma.dataRecord.findMany({
      where: {
        entityId,
        isActive: true,
        documentId: { not: doc.id },
        ...(f.fieldName === 'quantity_mwh'
          ? {
              fieldName: 'total_consumption_kwh',
              periodStart: { gte: f.periodStart },
              periodEnd: { lte: f.periodEnd },
            }
          : {
              fieldName: 'quantity_mwh',
              periodStart: { lte: f.periodStart },
              periodEnd: { gte: f.periodEnd },
            }),
      },
      select: { documentId: true, periodStart: true, periodEnd: true },
    })
    for (const r of around) if (r.documentId) ids.add(r.documentId)
    // A bill's certificate is judged against all the bills in its period.
    if (f.fieldName === 'total_consumption_kwh') {
      for (const cert of around) {
        const bills = await prisma.dataRecord.findMany({
          where: {
            entityId,
            isActive: true,
            fieldName: 'total_consumption_kwh',
            periodStart: { gte: cert.periodStart },
            periodEnd: { lte: cert.periodEnd },
          },
          select: { documentId: true },
        })
        for (const b of bills) if (b.documentId && b.documentId !== doc.id) ids.add(b.documentId)
      }
    }
  }
  return [...ids]
}

export async function runCrossValidation(entityId: string, documentId: string): Promise<CrossFinding[]> {
  const [doc] = await loadViews(entityId, [documentId])
  if (!doc) return []
  const others = await loadViews(entityId, await counterparts(entityId, doc))
  const findings = crossFindings(doc, others)

  for (const f of findings) {
    // The same comparison updates in place: a retry or a later save adds no row.
    const values = {
      valueA: f.valueA,
      valueB: f.valueB,
      tolerancePercent: f.tolerancePercent,
      discrepancyPercent: f.discrepancyPercent,
      passed: f.passed,
    }
    await prisma.crossValidationResult.upsert({
      where: {
        documentAId_documentBId_fieldName_recordAId_recordBId: {
          documentAId: f.documentAId,
          documentBId: f.documentBId,
          fieldName: f.fieldName,
          recordAId: f.recordAId,
          recordBId: f.recordBId,
        },
      },
      create: {
        entityId,
        documentAId: f.documentAId,
        documentBId: f.documentBId,
        fieldName: f.fieldName,
        recordAId: f.recordAId,
        recordBId: f.recordBId,
        ...values,
      },
      update: values,
    })
    if (f.passed) continue

    // Each side gets the flag, routed by its own domain; never the same finding twice.
    const already = await prisma.validationFlag.findMany({
      where: {
        dataRecordId: { in: f.recordIds },
        flagType: 'CROSS_DOC_DISCREPANCY',
        resolvedAt: null,
        message: f.message,
      },
      select: { dataRecordId: true },
    })
    const flagged = new Set(already.map(a => a.dataRecordId))
    const pending = f.recordIds
      .filter(id => !flagged.has(id))
      .map(dataRecordId => ({
        dataRecordId,
        flagType: 'CROSS_DOC_DISCREPANCY' as const,
        message: f.message,
        severity: 'WARNING' as const,
      }))
    if (pending.length > 0) {
      const owned = await stampFlagOwnership(pending, entityId)
      await prisma.validationFlag.createMany({ data: owned })
    }
  }
  return findings
}
