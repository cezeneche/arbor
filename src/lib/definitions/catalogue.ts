// The seed data dictionary — version 1 of the governed wording for every field
// that can become a stored DataRecord and therefore reach a buyer. Pure constants:
// no DB, no AI. The Layer 2 seeder writes these once; every later change is a new
// version via planNewVersion, never an edit here.
//
// Scope is deliberately NUMERIC_FIELDS, the set the review pipeline promotes into
// the store. Extraction reads far more fields than that, but a field that never
// becomes a record never travels to a counterparty and needs no agreed wording.
//
// Two rules govern the writing:
//
//  1. Plain English. An office manager at a five-person steel stockholder is the
//     reader (PRD §7). No framework names, no tier codes, no acronyms unexplained.
//  2. Every boundary states an inclusion AND an exclusion. "What is counted"
//     without "what is not counted" is where two companies quietly disagree while
//     both believing they agree — and that disagreement is invisible until an
//     auditor finds it.
//
// field_name is unique only WITHIN a domain. "quantity" on a fuel receipt is
// litres of diesel; "quantity" on a waste transfer note is tonnes of waste. The
// dictionary is keyed on the pair, and the seed intentionally carries several
// same-named entries to keep that honest.

import type { DataDomain } from '@/lib/constants'
import type { StoredFieldDefinition, DefinitionAdmissibility } from './registry'

export interface SeedDefinition {
  fieldName: string
  domain: DataDomain
  label: string
  definition: string
  boundary: string
  canonicalUnit: string | null
  admissibility: DefinitionAdmissibility
  sourceStandard: string
}

const SPEC = 'Arbor Admissibility Spec v1.0'

export const SEED_DEFINITIONS: SeedDefinition[] = [
  // LOGISTICS, added with line items (refocus 4E.1)
  {
    fieldName: 'quantity',
    domain: 'LOGISTICS',
    label: 'Goods delivered',
    definition: 'How much of one line of goods a delivery note says was delivered.',
    boundary:
      'Includes the quantity on the delivery note for that line, in the unit it is given in. Excludes goods ordered but not yet delivered and goods sent back on arrival; packaging is excluded only where the note lists it on its own line.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  // MATERIALS, added with line items (refocus 4E.1)
  {
    fieldName: 'quantity_ordered',
    domain: 'MATERIALS',
    label: 'Quantity ordered',
    definition: 'How much of one line of goods was ordered, as the purchase order states it.',
    boundary:
      'Includes the quantity on the order as raised or as changed by the person. Excludes what was delivered, which is counted from delivery notes and goods-in records, so an order is never added to what arrived.',
    canonicalUnit: null,
    admissibility: 'OPTIONAL',
    sourceStandard: SPEC,
  },
  // ENERGY
  {
    fieldName: 'total_consumption_kwh',
    domain: 'ENERGY',
    label: 'Energy used',
    definition:
      'The total electricity or gas your site drew from the supply network over the billing period shown on the bill.',
    boundary:
      'Includes all metered supply delivered to the site across the period, whether the meter was read or the reading was estimated. Excludes energy you generated on site and used yourself, energy you exported back to the grid, and energy used at any other site on a separate meter.',
    canonicalUnit: 'mj',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'total_consumption_m3',
    domain: 'ENERGY',
    label: 'Gas volume used',
    definition:
      'The volume of gas your site drew from the network over the billing period, as measured at the meter before any conversion to energy units.',
    boundary:
      'Includes the metered volume for the period stated on the bill. Excludes any volume already converted and reported as an energy figure elsewhere on the same bill, which would otherwise be counted twice.',
    canonicalUnit: 'm3',
    admissibility: 'CONDITIONAL',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'calorific_value',
    domain: 'ENERGY',
    label: 'Gas energy content',
    definition:
      'The energy content of the gas supplied, used by your supplier to convert the volume at your meter into an energy figure on the bill.',
    boundary:
      'Includes the value your supplier applied for this specific billing period. Excludes national or annual average figures not printed on your own bill, because the conversion cannot be checked against a value that was never used.',
    canonicalUnit: null,
    admissibility: 'CONDITIONAL',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'quantity',
    domain: 'ENERGY',
    label: 'Fuel purchased',
    definition:
      'The amount of fuel bought on this receipt or invoice — diesel, petrol, gas oil, LPG or similar.',
    boundary:
      'Includes the fuel delivered or drawn on the date shown. Excludes fuel ordered but not yet delivered, fuel returned, and any fuel purchased for resale rather than for your own use. Purchased is not the same as burned: a full tank at the period end has been bought but not yet consumed.',
    canonicalUnit: 'm3',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'quantity_mwh',
    domain: 'ENERGY',
    label: 'Renewable energy certified',
    definition:
      'The amount of renewable electricity covered by this certificate, as issued by the certifying body.',
    boundary:
      'Includes only the volume stated on the certificate for the stated generation year. Excludes any certificate already retired, already claimed for another period, or held on behalf of a third party — a certificate can only ever be counted once, by one holder.',
    canonicalUnit: 'mj',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // MATERIALS
  {
    fieldName: 'quantity',
    domain: 'MATERIALS',
    label: 'Material received',
    definition:
      'The amount of raw material or input received into your site on this delivery, as recorded on the delivery note or intake record.',
    boundary:
      'Includes material accepted into stock on the delivery date. Excludes material rejected on arrival, material still in transit, and packaging weight where the record distinguishes it. Received is not the same as used: material can sit in stock across several periods.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'total_value',
    domain: 'MATERIALS',
    label: 'Invoice total',
    definition: 'The total amount charged on this supplier invoice, in the currency shown on the invoice.',
    boundary:
      'Includes the goods and services billed on this invoice document. Excludes amounts on separate credit notes, amounts billed on other invoices for the same order, and any figure converted into another currency — the value stands in the currency it was issued in.',
    canonicalUnit: null,
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // PRODUCTION
  {
    fieldName: 'quantity_produced',
    domain: 'PRODUCTION',
    label: 'Amount produced',
    definition:
      'The amount of finished product your site made over the period covered by this production log or batch record.',
    boundary:
      'Includes saleable output that completed the process stage named on the record. Excludes work still in progress at the period end, scrap and rejected output, and material reprocessed from an earlier batch, which would otherwise be counted twice.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'energy_consumption_total',
    domain: 'PRODUCTION',
    label: 'Energy used in production',
    definition:
      'The energy consumed by the production process over the period covered by this production log, as recorded on the log itself.',
    boundary:
      'Includes energy attributed to the process stage named on the record. Excludes site energy not attributable to production — lighting, heating and offices — and excludes energy already reported on a utility bill for the same period unless the two are being deliberately cross-checked.',
    canonicalUnit: 'mj',
    admissibility: 'OPTIONAL',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'energy_consumption',
    domain: 'PRODUCTION',
    label: 'Process energy used',
    definition:
      'The energy consumed by the specific process described on this process data sheet over the stated period.',
    boundary:
      'Includes energy consumed by the named process only. Excludes energy for other processes on the same site and excludes any energy figure the sheet has already apportioned to a different process, so no unit of energy is attributed twice.',
    canonicalUnit: 'mj',
    admissibility: 'OPTIONAL',
    sourceStandard: SPEC,
  },

  // LOGISTICS
  {
    fieldName: 'shipment_weight',
    domain: 'LOGISTICS',
    label: 'Shipment weight',
    definition:
      'The weight of the goods moved on this shipment, as billed by the carrier on the freight invoice.',
    boundary:
      'Includes the weight the carrier charged against, for the legs covered by this invoice. Excludes legs invoiced separately by another carrier and excludes any volumetric or chargeable weight the carrier used for pricing where it differs from the actual weight — the figure recorded is the goods, not the billing basis.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'gross_weight',
    domain: 'LOGISTICS',
    label: 'Gross weight shipped',
    definition:
      'The total weight of the consignment as declared on the bill of lading, including its packaging.',
    boundary:
      'Includes goods plus packaging and pallets as presented to the carrier. Excludes the weight of the container or trailer itself, and excludes any part of the consignment released under a separate bill of lading.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // COMPLIANCE
  {
    fieldName: 'declared_weight',
    domain: 'COMPLIANCE',
    label: 'Weight declared to customs',
    definition:
      'The weight of goods declared to customs on this import entry, against the commodity code shown.',
    boundary:
      'Includes the net weight declared for this commodity code on this entry. Excludes other commodity codes on the same entry, which are separate records, and excludes any amendment made on a later entry unless that entry is itself submitted.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'quantity_tonnes',
    domain: 'COMPLIANCE',
    label: 'Goods quantity declared',
    definition:
      'The quantity of goods covered by this regulatory declaration, for the production period stated on it.',
    boundary:
      'Includes the quantity declared for the commodity code and production period named. Excludes goods produced in the period but declared separately, and excludes goods held in stock from an earlier period.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'embedded_emissions_tco2e',
    domain: 'COMPLIANCE',
    label: 'Emissions declared for these goods',
    definition:
      'The emissions figure stated on this declaration for the goods it covers. Arbor records the figure as declared — it does not calculate or check it.',
    boundary:
      'Includes the total the declarant stated for the commodity and production period named, on the methodology named. Excludes any figure Arbor might derive itself, because Arbor performs no emissions calculation, and excludes emissions from goods outside this declaration.',
    canonicalUnit: 'kg_co2e',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'embedded_emissions_per_tonne',
    domain: 'COMPLIANCE',
    label: 'Emissions per tonne declared',
    definition:
      'The emissions per tonne of goods stated on this declaration. Arbor records the figure as declared — it does not calculate or check it.',
    boundary:
      'Includes the intensity figure as printed, on the methodology and calculation tier named on the declaration. Excludes any figure derived by dividing one stored record by another, which would be a calculation Arbor does not perform.',
    canonicalUnit: null,
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // EMISSIONS
  {
    fieldName: 'total_co2e',
    domain: 'EMISSIONS',
    label: 'Total emissions reported',
    definition:
      'The total emissions figure stated in this carbon footprint report or assessment, for the data year the report covers.',
    boundary:
      'Includes the total exactly as the report states it, within the system boundary the report itself declares. Excludes anything outside that declared boundary, and excludes any recalculation — two reports on different boundaries are two different records, never one combined figure.',
    canonicalUnit: 'kg_co2e',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'factor_value',
    domain: 'EMISSIONS',
    label: 'Published conversion factor',
    definition:
      'A published conversion factor cited in this document, recorded so the source of any figure calculated from it can be traced.',
    boundary:
      'Includes the factor as published, for the activity type and reporting year stated by its publisher. Excludes any application of the factor to your own activity data — Arbor stores the factor and the activity separately and never multiplies one by the other.',
    canonicalUnit: null,
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // WASTE AND WATER
  {
    fieldName: 'quantity',
    domain: 'WASTE_AND_WATER',
    label: 'Waste transferred',
    definition:
      'The amount of waste transferred off site under this waste transfer or consignment note, by the disposal route stated on it.',
    boundary:
      'Includes waste handed to the licensed carrier on the date shown, for the disposal method named. Excludes waste still held on site, waste transferred under a different note, and material sold as a by-product rather than transferred as waste.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'quantity_m3',
    domain: 'WASTE_AND_WATER',
    label: 'Water used',
    definition:
      'The volume of water your site took from its stated source over the period covered by this record.',
    boundary:
      'Includes water withdrawn from the source named on the record for the stated period. Excludes water discharged or returned, water recycled and reused on site where the record reports it separately, and water drawn at any other site.',
    canonicalUnit: 'm3',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },

  // AGRICULTURE
  {
    fieldName: 'area_hectares',
    domain: 'AGRICULTURE',
    label: 'Area farmed',
    definition: 'The area of the field or parcel this yield record covers, as stated on the record.',
    boundary:
      'Includes the cropped area of the parcel named. Excludes uncropped margins, tracks and buildings within the parcel boundary, and excludes any area double-counted where two crops were grown on the same ground in one season.',
    canonicalUnit: 'm2',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'yield_quantity',
    domain: 'AGRICULTURE',
    label: 'Harvest quantity',
    definition:
      'The amount harvested from the field or parcel named on this record, for the harvest date stated.',
    boundary:
      'Includes the quantity taken off the parcel at harvest. Excludes crop left in the field, losses in storage after harvest, and any quantity already recorded against a different parcel or season.',
    canonicalUnit: 'kg',
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'nitrogen_content_percent',
    domain: 'AGRICULTURE',
    label: 'Nitrogen content of fertiliser',
    definition:
      'The proportion of nitrogen in the fertiliser product applied, as stated on the product label or application record.',
    boundary:
      'Includes the nitrogen declared for the product actually applied. Excludes phosphorus and potassium content, which are recorded separately, and excludes nitrogen from manure or crop residues unless that application is recorded in its own right.',
    canonicalUnit: null,
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
  {
    fieldName: 'average_herd_size',
    domain: 'AGRICULTURE',
    label: 'Average number of animals',
    definition:
      'The average number of animals of the stated species kept at this site across the period the record covers.',
    boundary:
      'Includes animals present at the named site across the stated period, averaged over that period rather than counted on one day. Excludes animals kept at other sites, animals held in transit, and any species recorded separately.',
    canonicalUnit: null,
    admissibility: 'COMPULSORY',
    sourceStandard: SPEC,
  },
]

/**
 * A stable id per field+domain. Re-running the seeder must not create a second
 * version 1 of the same wording, so the id is derived rather than generated.
 */
export function seedDefinitionId(fieldName: string, domain: DataDomain): string {
  return `seed-v1-${domain.toLowerCase()}-${fieldName}`
}

/** The seed dictionary as version 1, in force from `effectiveFrom` and open-ended. */
export function seedDefinitionsAsStored(effectiveFrom: Date): StoredFieldDefinition[] {
  return SEED_DEFINITIONS.map(d => ({
    id: seedDefinitionId(d.fieldName, d.domain),
    fieldName: d.fieldName,
    domain: d.domain,
    version: 1,
    effectiveFrom,
    effectiveTo: null,
    label: d.label,
    definition: d.definition,
    boundary: d.boundary,
    canonicalUnit: d.canonicalUnit,
    admissibility: d.admissibility,
    sourceStandard: d.sourceStandard,
  }))
}

// TYPED FACTS — version 1 of the plain English names of every value that is
// not a figure (refocus 4C.8). Facts are not keyed by
// domain: a certificate number or a delivery date means the same on every
// document. Like the figures above, later changes are new versions, never edits.
export interface FactDefinition {
  fieldName: string
  label: string
  definition: string
}

export const FACT_DEFINITIONS: FactDefinition[] = [
  {
    fieldName: 'account_holder_name',
    label: 'Account holder',
    definition: 'The name the supplier bills this account to.',
  },
  {
    fieldName: 'accreditation_body',
    label: 'Accreditation body',
    definition: 'The organisation that accredits the body which issued the certificate.',
  },
  {
    fieldName: 'activity_type',
    label: 'Activity',
    definition: 'The kind of activity the figures describe, as the document names it.',
  },
  {
    fieldName: 'application_date',
    label: 'Date applied',
    definition: 'The date the fertiliser or treatment was applied.',
  },
  {
    fieldName: 'application_method',
    label: 'How it was applied',
    definition: 'The method used to apply the fertiliser or treatment.',
  },
  {
    fieldName: 'application_rate_unit',
    label: 'Unit of the application rate',
    definition: 'The unit the application rate is given in.',
  },
  {
    fieldName: 'assurance_body',
    label: 'Assurance provider',
    definition: 'The organisation that checked the report.',
  },
  {
    fieldName: 'assurance_level',
    label: 'Level of assurance',
    definition: 'How thoroughly the report was checked, as the assurance statement says.',
  },
  {
    fieldName: 'audit_conclusion',
    label: 'Audit conclusion',
    definition: 'What the auditor concluded, in the report’s own words.',
  },
  { fieldName: 'audit_date', label: 'Audit date', definition: 'The date the audit took place.' },
  {
    fieldName: 'audit_or_verification_date',
    label: 'Audit or verification date',
    definition: 'The date the certificate holder was last audited or verified.',
  },
  {
    fieldName: 'audit_scope',
    label: 'What the audit covered',
    definition: 'The sites, products or activities the audit covered.',
  },
  {
    fieldName: 'auditee_name',
    label: 'Organisation audited',
    definition: 'The organisation the audit report is about.',
  },
  {
    fieldName: 'auditor_name',
    label: 'Auditor',
    definition: 'The person or firm who carried out the audit.',
  },
  {
    fieldName: 'bill_of_lading_number',
    label: 'Bill of lading number',
    definition: 'The number the carrier gave this bill of lading.',
  },
  { fieldName: 'bom_version', label: 'Version', definition: 'The version of the bill of materials.' },
  { fieldName: 'breed', label: 'Breed', definition: 'The breed of the livestock.' },
  { fieldName: 'buyer_name', label: 'Buyer', definition: 'The organisation placing the order.' },
  {
    fieldName: 'calculation_methodology',
    label: 'How it was calculated',
    definition: 'The method the document says was used to work out its figures.',
  },
  {
    fieldName: 'calculation_tier',
    label: 'Calculation level',
    definition: 'The level of detail of the calculation method, as the document states it.',
  },
  {
    fieldName: 'calorific_value_unit',
    label: 'Unit of the gas energy content',
    definition: 'The unit the gas energy content is given in.',
  },
  { fieldName: 'carrier_name', label: 'Carrier', definition: 'The company that moved the goods.' },
  {
    fieldName: 'certificate_holder_name',
    label: 'Certificate holder',
    definition: 'The organisation the certificate was issued to.',
  },
  {
    fieldName: 'certificate_number',
    label: 'Certificate number',
    definition:
      'The number that identifies this certificate. Each certificate has its own, so a number seen twice means the same certificate.',
  },
  {
    fieldName: 'certificate_type',
    label: 'Type of certificate',
    definition: 'What kind of certificate this is.',
  },
  {
    fieldName: 'certification_reference',
    label: 'Certification reference',
    definition: 'The reference of the certification scheme the crop is grown under.',
  },
  {
    fieldName: 'certification_standard',
    label: 'Certification standard',
    definition: 'The standard the land or product is certified against.',
  },
  {
    fieldName: 'citation_author',
    label: 'Author',
    definition: 'Who wrote the source the factor is taken from.',
  },
  {
    fieldName: 'citation_publisher',
    label: 'Publisher',
    definition: 'Who published the source the factor is taken from.',
  },
  {
    fieldName: 'citation_url_or_doi',
    label: 'Link to the source',
    definition: 'Where the source the factor is taken from can be found.',
  },
  {
    fieldName: 'commodity_code',
    label: 'Commodity code',
    definition: 'The customs code for the goods, as declared.',
  },
  {
    fieldName: 'commodity_description',
    label: 'Description of the goods',
    definition: 'The goods as the declaration describes them.',
  },
  {
    fieldName: 'consignee_name',
    label: 'Receiver',
    definition: 'The organisation the goods were delivered to.',
  },
  {
    fieldName: 'container_numbers',
    label: 'Container numbers',
    definition: 'The shipping containers the goods travelled in.',
  },
  {
    fieldName: 'container_reference',
    label: 'Container',
    definition: 'The shipping container this charge relates to.',
  },
  {
    fieldName: 'contractor_licence',
    label: 'Contractor licence',
    definition: 'The waste contractor’s licence or permit number.',
  },
  {
    fieldName: 'contractor_name',
    label: 'Waste contractor',
    definition: 'The company that took the waste away.',
  },
  {
    fieldName: 'country_of_dispatch',
    label: 'Country sent from',
    definition: 'The country the goods were sent from.',
  },
  {
    fieldName: 'country_of_origin',
    label: 'Country of origin',
    definition: 'The country the goods were made in, as declared.',
  },
  { fieldName: 'crop_type', label: 'Crop', definition: 'The crop grown.' },
  { fieldName: 'crop_variety', label: 'Variety', definition: 'The variety of the crop.' },
  {
    fieldName: 'currency',
    label: 'Currency',
    definition: 'The currency the amounts on the document are in.',
  },
  {
    fieldName: 'custody_stages',
    label: 'Stages of custody',
    definition: 'Each organisation that held the goods, in order, as the document lists them.',
  },
  {
    fieldName: 'customs_procedure',
    label: 'Customs procedure',
    definition: 'The customs procedure the goods were declared under.',
  },
  {
    fieldName: 'data_year',
    label: 'Year the figures cover',
    definition: 'The year the document’s figures relate to.',
  },
  { fieldName: 'date_of_issue', label: 'Date issued', definition: 'The date the document was issued.' },
  {
    fieldName: 'declarant_name',
    label: 'Declarant',
    definition: 'The person or company that made the declaration.',
  },
  {
    fieldName: 'declaration_date',
    label: 'Declaration date',
    definition: 'The date the declaration was made.',
  },
  {
    fieldName: 'declaration_reference',
    label: 'Declaration reference',
    definition: 'The reference customs gave the declaration.',
  },
  {
    fieldName: 'declared_value',
    label: 'Declared value',
    definition: 'The value of the goods as declared to customs.',
  },
  { fieldName: 'delivery_date', label: 'Delivery date', definition: 'The date the goods were delivered.' },
  {
    fieldName: 'delivery_due_date',
    label: 'Delivery due',
    definition: 'The date the goods are due to be delivered.',
  },
  {
    fieldName: 'delivery_note_reference',
    label: 'Delivery note number',
    definition: 'The number of the delivery note.',
  },
  {
    fieldName: 'destination_city',
    label: 'Destination town or city',
    definition: 'Where the goods were taken to.',
  },
  {
    fieldName: 'destination_country',
    label: 'Destination country',
    definition: 'The country the goods were taken to.',
  },
  {
    fieldName: 'disposal_method',
    label: 'How it was disposed of',
    definition: 'What happened to the waste: recycled, recovered, landfilled and so on.',
  },
  {
    fieldName: 'distance_km',
    label: 'Distance',
    definition: 'How far the goods travelled, as the document states it.',
  },
  {
    fieldName: 'document_reference',
    label: 'Document number',
    definition: 'The number that identifies this document.',
  },
  { fieldName: 'effective_date', label: 'Effective from', definition: 'The date the document takes effect.' },
  {
    fieldName: 'emission_factors_cited',
    label: 'Factors quoted',
    definition: 'The emission factors the document says it used, as written.',
  },
  {
    fieldName: 'energy_unit',
    label: 'Unit of energy',
    definition: 'The unit the energy figures are given in.',
  },
  { fieldName: 'entity_name', label: 'Organisation', definition: 'The organisation the document is about.' },
  { fieldName: 'expiry_date', label: 'Expiry date', definition: 'The last date the certificate is valid.' },
  { fieldName: 'factor_unit', label: 'Unit of the factor', definition: 'The unit the factor is given in.' },
  {
    fieldName: 'feed_quantity',
    label: 'Amount of feed',
    definition: 'How much feed was given, as the document states it.',
  },
  { fieldName: 'feed_type', label: 'Type of feed', definition: 'The kind of feed given.' },
  { fieldName: 'feed_unit', label: 'Unit of feed', definition: 'The unit the amount of feed is given in.' },
  {
    fieldName: 'final_entity',
    label: 'Final holder',
    definition: 'The last organisation to hold the goods.',
  },
  {
    fieldName: 'freight_invoice_reference',
    label: 'Freight invoice number',
    definition: 'The number of the freight invoice for this delivery.',
  },
  { fieldName: 'fuel_type', label: 'Fuel', definition: 'The fuel bought.' },
  {
    fieldName: 'generation_country',
    label: 'Country generated in',
    definition: 'The country the renewable electricity was generated in.',
  },
  {
    fieldName: 'geographic_coordinates',
    label: 'Location',
    definition: 'Where the land is, as coordinates.',
  },
  {
    fieldName: 'ghg_included',
    label: 'Gases included',
    definition: 'Which greenhouse gases the figures include.',
  },
  {
    fieldName: 'gross_weight_unit',
    label: 'Unit of the gross weight',
    definition: 'The unit the gross weight is given in.',
  },
  { fieldName: 'harvest_date', label: 'Harvest date', definition: 'The date the crop was harvested.' },
  {
    fieldName: 'holder_name',
    label: 'Certificate holder',
    definition: 'The organisation that holds the certificate.',
  },
  {
    fieldName: 'import_date',
    label: 'Import date',
    definition: 'The date the goods were imported. Typed in when the document gave none.',
  },
  { fieldName: 'importer_name', label: 'Importer', definition: 'The organisation importing the goods.' },
  {
    fieldName: 'inputs',
    label: 'Inputs',
    definition: 'What goes into the process, as the document lists it.',
  },
  {
    fieldName: 'invoice_date',
    label: 'Invoice date',
    definition: 'The date the invoice or bill was issued.',
  },
  { fieldName: 'invoice_number', label: 'Invoice number', definition: 'The number of the invoice or bill.' },
  { fieldName: 'issue_date', label: 'Date issued', definition: 'The date the certificate was issued.' },
  {
    fieldName: 'issuing_body',
    label: 'Issued by',
    definition: 'The organisation that issued the certificate.',
  },
  {
    fieldName: 'land_parcel_reference',
    label: 'Land parcel',
    definition: 'The reference of the piece of land the certificate covers.',
  },
  { fieldName: 'land_use_type', label: 'Land use', definition: 'What the land is used for.' },
  {
    fieldName: 'limitations_noted',
    label: 'Limitations noted',
    definition: 'Any limits on the work the report says it had.',
  },
  {
    fieldName: 'indirect_emissions_per_tonne',
    label: 'Indirect emissions per tonne, as declared',
    definition:
      'The emissions from the electricity used to make each tonne, as the supplier declares them. Not calculated by Arbor.',
  },
  {
    fieldName: 'installation_name',
    label: 'Installation',
    definition: 'The plant or works where the goods were made, as the supplier names it.',
  },
  {
    fieldName: 'operator_name',
    label: 'Operator',
    definition: 'The company that runs the installation where the goods were made.',
  },
  {
    fieldName: 'line_description',
    label: 'Line',
    definition: 'What one line of the document is for, as the document describes it.',
  },
  {
    fieldName: 'line_items',
    label: 'Lines',
    definition:
      'The lines of the document. Each is saved as its own line, with its description and quantity.',
  },
  {
    fieldName: 'line_quantity',
    label: 'Quantity on the line',
    definition: 'How much one line lists, as written. Kept as text where the line is not goods moving.',
  },
  {
    fieldName: 'line_unit_price',
    label: 'Price per unit',
    definition: 'The price of one unit on this line, as printed. Not converted.',
  },
  {
    fieldName: 'log_or_batch_reference',
    label: 'Log or batch number',
    definition: 'The number of the production log or batch.',
  },
  {
    fieldName: 'material_misstatements',
    label: 'Errors found',
    definition: 'Any significant errors the auditor found.',
  },
  {
    fieldName: 'material_specification',
    label: 'Material specification',
    definition: 'The specification of the material, as written.',
  },
  { fieldName: 'material_type', label: 'Material', definition: 'The material received.' },
  {
    fieldName: 'meter_reference',
    label: 'Meter reference',
    definition:
      'The meter the bill is for, such as its MPAN or MPRN. Two meters are two supplies, even at one site.',
  },
  { fieldName: 'methodology', label: 'Method', definition: 'The method the document says it used.' },
  {
    fieldName: 'methodology_stated',
    label: 'Method stated',
    definition: 'The method the document says it followed.',
  },
  { fieldName: 'mode_of_transport', label: 'How it travelled', definition: 'Road, rail, sea or air.' },
  {
    fieldName: 'multimodal_leg_breakdown',
    label: 'Legs of the journey',
    definition: 'Each part of the journey, as the document lists them.',
  },
  { fieldName: 'origin_city', label: 'Origin town or city', definition: 'Where the goods were collected.' },
  {
    fieldName: 'origin_country',
    label: 'Origin country',
    definition: 'The country the goods were collected in.',
  },
  {
    fieldName: 'origin_entity',
    label: 'First holder',
    definition: 'The first organisation to hold the goods.',
  },
  {
    fieldName: 'outputs',
    label: 'Outputs',
    definition: 'What comes out of the process, as the document lists it.',
  },
  { fieldName: 'period_end', label: 'Period end', definition: 'The last day the document’s figures cover.' },
  {
    fieldName: 'period_start',
    label: 'Period start',
    definition: 'The first day the document’s figures cover.',
  },
  {
    fieldName: 'phosphorus_content_percent',
    label: 'Phosphorus content',
    definition: 'The share of phosphorus in the fertiliser, as stated.',
  },
  { fieldName: 'po_date', label: 'Order date', definition: 'The date the purchase order was raised.' },
  { fieldName: 'po_number', label: 'Purchase order number', definition: 'The number of the purchase order.' },
  {
    fieldName: 'port_of_discharge',
    label: 'Port of arrival',
    definition: 'The port the goods were unloaded at.',
  },
  {
    fieldName: 'port_of_loading',
    label: 'Port of loading',
    definition: 'The port the goods were loaded at.',
  },
  {
    fieldName: 'potassium_content_percent',
    label: 'Potassium content',
    definition: 'The share of potassium in the fertiliser, as stated.',
  },
  { fieldName: 'preparer_name', label: 'Prepared by', definition: 'Who prepared the document.' },
  {
    fieldName: 'process_stage',
    label: 'Process stage',
    definition: 'The stage of production the document covers.',
  },
  { fieldName: 'process_type', label: 'Process', definition: 'The kind of process the document describes.' },
  { fieldName: 'product_name', label: 'Product', definition: 'The product the document is about.' },
  {
    fieldName: 'product_specification',
    label: 'Product specification',
    definition: 'The specification of the product, as written.',
  },
  { fieldName: 'product_type', label: 'Product', definition: 'The kind of product.' },
  {
    fieldName: 'production_period_end',
    label: 'Production period end',
    definition: 'The last day of the production period.',
  },
  {
    fieldName: 'production_period_start',
    label: 'Production period start',
    definition: 'The first day of the production period.',
  },
  {
    fieldName: 'publication_date',
    label: 'Date published',
    definition: 'The date the source was published.',
  },
  {
    fieldName: 'publication_year',
    label: 'Year published',
    definition: 'The year the source was published.',
  },
  { fieldName: 'purchase_date', label: 'Purchase date', definition: 'The date the purchase was made.' },
  {
    fieldName: 'purchase_order_reference',
    label: 'Purchase order number',
    definition: 'The purchase order this document relates to.',
  },
  { fieldName: 'purchaser_name', label: 'Bought by', definition: 'The organisation that bought the fuel.' },
  {
    fieldName: 'quantity_applied_per_hectare',
    label: 'Amount applied per hectare',
    definition: 'How much was applied per hectare, as the document states it.',
  },
  {
    fieldName: 'read_type',
    label: 'Meter reading',
    definition: 'Whether the meter was actually read or the reading was estimated.',
  },
  {
    fieldName: 'receipt_or_invoice_number',
    label: 'Receipt number',
    definition: 'The number of the receipt or invoice.',
  },
  {
    fieldName: 'receiving_entity',
    label: 'Received by',
    definition: 'The organisation that received the goods.',
  },
  { fieldName: 'receiving_site', label: 'Site received at', definition: 'The site the goods arrived at.' },
  {
    fieldName: 'record_reference',
    label: 'Record number',
    definition: 'The number that identifies this record.',
  },
  {
    fieldName: 'report_reference',
    label: 'Report number',
    definition: 'The number that identifies this report.',
  },
  { fieldName: 'report_title', label: 'Report title', definition: 'The title of the report.' },
  {
    fieldName: 'reporting_framework',
    label: 'Reporting framework',
    definition: 'The framework the report says it follows.',
  },
  {
    fieldName: 'reporting_period_end',
    label: 'Reporting period end',
    definition: 'The last day the report covers.',
  },
  {
    fieldName: 'reporting_period_start',
    label: 'Reporting period start',
    definition: 'The first day the report covers.',
  },
  { fieldName: 'reporting_year', label: 'Reporting year', definition: 'The year the report covers.' },
  {
    fieldName: 'responding_entity',
    label: 'Answered by',
    definition: 'The organisation that answered the questionnaire.',
  },
  {
    fieldName: 'response_completeness',
    label: 'How complete the answers are',
    definition: 'How much of the questionnaire was answered, as stated.',
  },
  {
    fieldName: 'scope',
    label: 'What it covers',
    definition: 'The sites, products or activities the certificate covers.',
  },
  {
    fieldName: 'scope_1_co2e',
    label: 'Direct emissions',
    definition: 'Emissions from sources the organisation owns or controls, as the document states them.',
  },
  {
    fieldName: 'scope_1_total',
    label: 'Direct emissions, total',
    definition: 'The total of the organisation’s direct emissions, as stated.',
  },
  {
    fieldName: 'scope_2_co2e',
    label: 'Emissions from energy bought',
    definition: 'Emissions from the electricity, heat or steam the organisation bought, as stated.',
  },
  {
    fieldName: 'scope_2_total',
    label: 'Emissions from energy bought, total',
    definition: 'The total of emissions from energy bought, as stated.',
  },
  {
    fieldName: 'scope_3_co2e',
    label: 'Other indirect emissions',
    definition: 'Emissions in the organisation’s supply chain, as stated.',
  },
  {
    fieldName: 'scope_3_total',
    label: 'Other indirect emissions, total',
    definition: 'The total of other indirect emissions, as stated.',
  },
  {
    fieldName: 'scope_of_certification',
    label: 'What it covers',
    definition: 'The products or activities the certificate covers.',
  },
  { fieldName: 'season', label: 'Season', definition: 'The growing season.' },
  { fieldName: 'shipment_date', label: 'Shipment date', definition: 'The date the goods were shipped.' },
  { fieldName: 'shipper_name', label: 'Sender', definition: 'The organisation that sent the goods.' },
  {
    fieldName: 'site_address',
    label: 'Site address',
    definition: 'The address of the site the bill is for.',
  },
  { fieldName: 'site_name', label: 'Site', definition: 'The site the document is about.' },
  {
    fieldName: 'site_or_field_id',
    label: 'Site or field',
    definition: 'The site or field the record is for.',
  },
  {
    fieldName: 'site_or_vehicle_reference',
    label: 'Site or vehicle',
    definition: 'The site or vehicle the fuel was for.',
  },
  { fieldName: 'source', label: 'Source', definition: 'Where the figure comes from, as the document says.' },
  {
    fieldName: 'source_document_title',
    label: 'Source title',
    definition: 'The title of the source the factor is taken from.',
  },
  { fieldName: 'species', label: 'Species', definition: 'The kind of animal.' },
  {
    fieldName: 'standard',
    label: 'Standard',
    definition: 'The standard the certificate is issued against, such as ISO 14001.',
  },
  {
    fieldName: 'standard_applied',
    label: 'Standard applied',
    definition: 'The standard the audit was carried out against.',
  },
  {
    fieldName: 'standing_charge',
    label: 'Standing charge',
    definition: 'The daily charge for the supply, as printed on the bill.',
  },
  {
    fieldName: 'supplier_invoice_reference',
    label: 'Supplier invoice number',
    definition: 'The supplier’s invoice this delivery relates to.',
  },
  {
    fieldName: 'supplier_name',
    label: 'Supplier',
    definition: 'The company that supplied the goods, energy or service.',
  },
  {
    fieldName: 'supplier_registration_number',
    label: 'Supplier registration number',
    definition: 'The supplier’s company or tax registration number.',
  },
  {
    fieldName: 'supporting_data_reference',
    label: 'Supporting document',
    definition: 'The reference of the document behind the declared figures.',
  },
  {
    fieldName: 'system_boundary',
    label: 'What the figures include',
    definition: 'Where the document draws the line around what it counts.',
  },
  { fieldName: 'tariff_name', label: 'Tariff', definition: 'The name of the tariff on the bill.' },
  {
    fieldName: 'technology_type',
    label: 'How it was generated',
    definition: 'Wind, solar, hydro and so on.',
  },
  {
    fieldName: 'total_co2e_unit',
    label: 'Unit of total emissions',
    definition: 'The unit the total emissions are given in.',
  },
  { fieldName: 'total_energy_gwh', label: 'Total energy', definition: 'The total energy the report states.' },
  {
    fieldName: 'total_mass_per_unit',
    label: 'Mass per unit',
    definition: 'The mass of one unit of the product, as stated.',
  },
  {
    fieldName: 'total_mass_unit',
    label: 'Unit of mass per unit',
    definition: 'The unit the mass per unit is given in.',
  },
  {
    fieldName: 'total_quantity_applied',
    label: 'Total amount applied',
    definition: 'How much was applied in total, as stated.',
  },
  { fieldName: 'total_unit', label: 'Unit of the total', definition: 'The unit the total is given in.' },
  { fieldName: 'unit', label: 'Unit', definition: 'The unit the main figure is given in.' },
  {
    fieldName: 'unit_rate_p_per_kwh',
    label: 'Unit rate',
    definition: 'The price per unit of energy, as printed on the bill.',
  },
  { fieldName: 'use_type', label: 'Use', definition: 'What the water was used for.' },
  { fieldName: 'vat_number', label: 'VAT number', definition: 'The supplier’s VAT registration number.' },
  { fieldName: 'vessel_name', label: 'Vessel', definition: 'The ship the goods travelled on.' },
  {
    fieldName: 'vintage_year',
    label: 'Year generated',
    definition: 'The year the renewable electricity was generated.',
  },
  {
    fieldName: 'waste_classification',
    label: 'Waste code',
    definition: 'The code that classifies the waste.',
  },
  {
    fieldName: 'waste_generated_tonnes',
    label: 'Waste produced',
    definition: 'The amount of waste the report states.',
  },
  { fieldName: 'waste_type', label: 'Type of waste', definition: 'The kind of waste.' },
  {
    fieldName: 'water_source_type',
    label: 'Water source',
    definition: 'Where the water came from: mains, borehole, river and so on.',
  },
  {
    fieldName: 'water_withdrawal_m3',
    label: 'Water taken',
    definition: 'The amount of water taken, as the report states it.',
  },
  { fieldName: 'weight_unit', label: 'Unit of weight', definition: 'The unit the weight is given in.' },
  { fieldName: 'yield_unit', label: 'Unit of yield', definition: 'The unit the yield is given in.' },
]
