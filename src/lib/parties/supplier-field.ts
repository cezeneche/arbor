// Which field names the supplier on each kind of document (refocus 4E.3).
// A delivery note's supplier is its shipper; a freight invoice's, its carrier;
// a supplier's emissions statement's, the operator of the installation.
const FIELD: Record<string, string> = {
  DELIVERY_NOTE: 'shipper_name',
  FREIGHT_INVOICE: 'carrier_name',
  WASTE_RECORD: 'contractor_name',
  CBAM_DECLARATION: 'operator_name',
}

/** Kinds of document that have no supplier: a company's own records and certificates. */
const NONE = new Set([
  'PRODUCTION_LOG',
  'PROCESS_DATA_SHEET',
  'BILL_OF_MATERIALS',
  'RENEWABLE_CERTIFICATE',
  'ENVIRONMENTAL_CERTIFICATE',
  'PRODUCT_CERTIFICATE',
  'LAND_USE_CERTIFICATE',
  'CHAIN_OF_CUSTODY',
  'CROP_YIELD_RECORD',
  'FERTILISER_RECORD',
  'LIVESTOCK_RECORD',
  'ESG_REPORT',
  'AUDIT_REPORT',
  'CARBON_FOOTPRINT_REPORT',
  'EMISSIONS_FACTOR_DOC',
  'CUSTOMS_DECLARATION',
])

export function supplierField(documentType: string): string | null {
  if (NONE.has(documentType)) return null
  return FIELD[documentType] ?? 'supplier_name'
}
