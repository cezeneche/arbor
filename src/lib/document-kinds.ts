// Every kind of document, with the name a person sees. Shared by the upload
// form and the review list's filter (refocus 4H.10).
export const DOCUMENT_TYPES: readonly { value: string; label: string }[] = [
  { value: 'ELECTRICITY_BILL', label: 'Electricity Bill' },
  { value: 'GAS_BILL', label: 'Gas Bill' },
  { value: 'FUEL_RECEIPT', label: 'Fuel Purchase Receipt' },
  { value: 'RENEWABLE_CERTIFICATE', label: 'Renewable Energy Certificate (REGO/REC/GO)' },
  { value: 'PRODUCTION_LOG', label: 'Production Log / Batch Record' },
  { value: 'MATERIAL_INTAKE', label: 'Material Intake Record' },
  { value: 'BILL_OF_MATERIALS', label: 'Bill of Materials' },
  { value: 'PROCESS_DATA_SHEET', label: 'Process Data Sheet' },
  { value: 'FREIGHT_INVOICE', label: 'Freight Invoice' },
  { value: 'DELIVERY_NOTE', label: 'Delivery Note' },
  { value: 'CUSTOMS_DECLARATION', label: 'Customs Declaration' },
  { value: 'BILL_OF_LADING', label: 'Bill of Lading' },
  { value: 'SUPPLIER_INVOICE', label: 'Supplier Invoice' },
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'CBAM_DECLARATION', label: 'CBAM Declaration' },
  { value: 'PRODUCT_CERTIFICATE', label: 'Product Certificate' },
  { value: 'ENVIRONMENTAL_CERTIFICATE', label: 'Environmental Management Certificate' },
  { value: 'CARBON_FOOTPRINT_REPORT', label: 'Carbon Footprint Report / LCA' },
  { value: 'WASTE_RECORD', label: 'Waste Disposal Record' },
  { value: 'WATER_RECORD', label: 'Water Use Record' },
  { value: 'CROP_YIELD_RECORD', label: 'Crop Yield Record' },
  { value: 'FERTILISER_RECORD', label: 'Fertiliser Application Record' },
  { value: 'LIVESTOCK_RECORD', label: 'Livestock Record' },
  { value: 'LAND_USE_CERTIFICATE', label: 'Land Use Certificate' },
  { value: 'CHAIN_OF_CUSTODY', label: 'Chain of Custody' },
  { value: 'OTHER', label: 'Other' },
]

/** The name a person sees for a kind of document; the code itself when unknown. */
export function documentKindName(value: string): string {
  return DOCUMENT_TYPES.find(t => t.value === value)?.label ?? value
}
