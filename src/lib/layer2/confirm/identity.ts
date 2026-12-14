// What makes two saved documents the same thing (refocus 4C.4). Pure.
//
// docs/design/typed-records.md, "Supersession by identity". Supersession used to
// match on organisation, domain, field and period, so two sites' bills for one
// month, or two fuel receipts from one day, looked like one thing read twice.
// An identity says what a document is of. Different identities never replace
// each other; the same identity is the same thing read again, which is what a
// correction is. A document nothing identifies has no identity, and today's
// rule applies to it unchanged.
import type { EventKind } from '@prisma/client'

export interface DocumentIdentity {
  kind: EventKind
  identity: string
}

/** One spelling per reference: letters and digits only, upper case. */
function norm(value: string | undefined): string | null {
  const v = (value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return v || null
}

const day = (d: Date) => d.toISOString().slice(0, 10)

/** A supplier's name as part of an identity: two suppliers may share invoice numbers. */
function supplierPart(values: ReadonlyMap<string, string>): string {
  return norm(values.get('supplier_name')) ?? ''
}

type Rule = (
  values: ReadonlyMap<string, string>,
  period: { start: Date; end: Date },
) => DocumentIdentity | null

const meterPeriod: Rule = (values, period) => {
  const meter = norm(values.get('meter_reference'))
  if (meter) {
    return { kind: 'METER_PERIOD', identity: `meter:${meter}|${day(period.start)}|${day(period.end)}` }
  }
  // A bill whose meter was not read is still identified by its own number.
  const bill = norm(values.get('invoice_number')) ?? norm(values.get('record_reference'))
  return bill ? { kind: 'METER_PERIOD', identity: `bill:${bill}` } : null
}

const byReference =
  (field: string, kind: EventKind, prefix: string, withSupplier: boolean): Rule =>
  values => {
    const ref = norm(values.get(field))
    if (!ref) return null
    return { kind, identity: `${prefix}:${withSupplier ? `${supplierPart(values)}|` : ''}${ref}` }
  }

const RULES: Record<string, Rule> = {
  ELECTRICITY_BILL: meterPeriod,
  GAS_BILL: meterPeriod,
  WATER_RECORD: meterPeriod,
  FUEL_RECEIPT: byReference('receipt_or_invoice_number', 'PURCHASE', 'receipt', true),
  SUPPLIER_INVOICE: byReference('invoice_number', 'PURCHASE', 'invoice', true),
  FREIGHT_INVOICE: byReference('invoice_number', 'PURCHASE', 'freight', true),
  PURCHASE_ORDER: byReference('po_number', 'PURCHASE', 'po', true),
  DELIVERY_NOTE: byReference('delivery_note_reference', 'DELIVERY_LINE', 'delivery', true),
  MATERIAL_INTAKE: byReference('delivery_note_reference', 'DELIVERY_LINE', 'delivery', true),
  WASTE_RECORD: byReference('record_reference', 'OTHER', 'waste', false),
  PRODUCTION_LOG: byReference('log_or_batch_reference', 'OTHER', 'production', false),
  // A certificate number is unique to its certificate: saving one twice is
  // double counting, whichever type it was filed as.
  RENEWABLE_CERTIFICATE: byReference('certificate_number', 'OTHER', 'certificate', false),
  ENVIRONMENTAL_CERTIFICATE: byReference('certificate_number', 'OTHER', 'certificate', false),
  PRODUCT_CERTIFICATE: byReference('certificate_number', 'OTHER', 'certificate', false),
  LAND_USE_CERTIFICATE: byReference('certificate_number', 'OTHER', 'certificate', false),
  CHAIN_OF_CUSTODY: byReference('document_reference', 'OTHER', 'custody', false),
  BILL_OF_LADING: byReference('bill_of_lading_number', 'OTHER', 'lading', false),
  AUDIT_REPORT: byReference('report_reference', 'OTHER', 'audit', false),
  BILL_OF_MATERIALS: values => {
    const product = norm(values.get('product_type'))
    const version = norm(values.get('bom_version'))
    return product && version ? { kind: 'OTHER', identity: `bom:${product}|${version}` } : null
  },
}

/** Identities that name one certificate: a second save of one is double counting. */
export function isCertificateIdentity(identity: string | null | undefined): boolean {
  return Boolean(identity?.startsWith('certificate:'))
}

/**
 * The document's identity from its confirmed values, or null. Customs and CBAM
 * documents have none here: their goods lines are positional, and each line
 * becomes its own event in 4E.1.
 */
export function documentIdentity(
  documentType: string,
  values: ReadonlyMap<string, string>,
  period: { start: Date; end: Date },
): DocumentIdentity | null {
  const rule = RULES[documentType]
  return rule ? rule(values, period) : null
}
