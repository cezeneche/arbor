# arbor — Document Field Admissibility Specification

**Version:** 1.1 **DRAFT, awaiting the owner's approval** (refocus item 5.4)
**Replaces:** v1.0 (May 2026), which lives in the project memory. Until the owner approves this draft, v1.0 is the spec; nothing in the code changed to make this draft.
**Owner:** Nucleos Compliance Ltd (the contracting name is an open question for counsel; `docs/marketing/sprint-1.md` C16)

## What changed from v1.0

1. **The spec now lives in the repository,** and `src/lib/__tests__/admissibility-spec.test.ts` holds Part A's tables to `src/lib/extraction/field-definitions.ts` field by field, and checks that each Part B rule names code and tests that exist. Code, spec and tests agree rule by rule, or the suite fails.
2. **Part A** is v1.0 unchanged, plus what the code already does:
   - four types with no v1.0 section (§9);
   - the fields that carry out two v1.0 rules (the multimodal leg breakdown, §3.1; the full citation for `source = OTHER`, §5.1);
   - three optional scope totals on carbon footprint reports (§5.2).
3. **Part B** is new: spreadsheets and exports, pictures and unreadable values, typed facts, legacy formats, and the "is it yours?" answer.

**For the owner to decide:** approve Part A's additions as the code has them, or say which to change; approve each Part B rule. Once approved, the version line drops "DRAFT" and the memory copy is replaced by a pointer to this file.

---

# Part A — Document types and their fields

## How Admissibility Works

- **Compulsory:** Must be present and extractable for Tier A. Absence → critical flag → downgrade to Tier B.
- **Conditional:** Required when a stated condition is true. Absence when condition is met → warning flag.
- **Optional:** Adds value but does not affect admissibility.
- **Cross-validated against:** Other document types compared; discrepancies beyond tolerance → cross-validation flag.

---

## Tier Summary

| Tier | Condition |
|------|-----------|
| **A** | All compulsory fields present. All conditional fields present where conditions apply. No unresolved critical flags. |
| **B** | One or more compulsory fields absent, OR read_type = ESTIMATED, OR unresolved critical flag. Data recorded but not document-verified. |
| **C** | No document submitted. Published default factor applied. Source cited. Always flagged as estimated. |

A Tier B outcome is not a failure — it is an honest record. Upgrade by submitting a more complete document or resolving flags with supplementary evidence.

---

## 1. Energy Documents

### 1.1 Electricity Bill

| Field | Type | Admissibility |
|-------|------|---------------|
| account_holder_name | String | Compulsory |
| site_address | String | Compulsory |
| meter_reference | String (MPAN or serial) | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| total_consumption_kwh | Float | Compulsory |
| read_type | Enum: ACTUAL / ESTIMATED | Compulsory |
| supplier_name | String | Compulsory |
| invoice_number | String | Compulsory |
| invoice_date | Date | Compulsory |
| tariff_name | String | Optional |
| unit_rate_p_per_kwh | Float | Optional |
| standing_charge | Float | Optional |
| vat_number | String | Optional |

**Rules:** read_type = ESTIMATED → Tier B regardless of other fields. Subsequent ACTUAL read covering same period upgrades it.  
**Cross-validated against:** Production logs (plausible consumption relative to output), REGOs (certificate quantity must not exceed metered consumption).

---

### 1.2 Gas Bill

| Field | Type | Admissibility |
|-------|------|---------------|
| account_holder_name | String | Compulsory |
| site_address | String | Compulsory |
| meter_reference | String (MPRN or serial) | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| total_consumption_kwh | Float | Compulsory |
| read_type | Enum: ACTUAL / ESTIMATED | Compulsory |
| supplier_name | String | Compulsory |
| invoice_number | String | Compulsory |
| invoice_date | Date | Compulsory |
| total_consumption_m3 | Float | Conditional — if kWh derived from m³ |
| calorific_value | Float | Conditional — if m³→kWh conversion present |
| calorific_value_unit | String (MJ/m³) | Conditional — required with calorific_value |

**Rules:** Calorific value conversion present but value not stated → kWh unverifiable → Tier B.  
**Cross-validated against:** Production logs, process data sheets.

---

### 1.3 Fuel Purchase Receipt

| Field | Type | Admissibility |
|-------|------|---------------|
| purchaser_name | String | Compulsory |
| fuel_type | Enum: DIESEL / HVO / PETROL / LPG / CNG / FUEL_OIL / OTHER | Compulsory |
| quantity | Float | Compulsory |
| unit | Enum: LITRES / KG / GALLONS_UK / GALLONS_US | Compulsory |
| purchase_date | Date | Compulsory |
| supplier_name | String | Compulsory |
| receipt_or_invoice_number | String | Compulsory |
| use_type | Enum: STATIONARY_COMBUSTION / TRANSPORT / BOTH | Compulsory |
| site_or_vehicle_reference | String | Conditional — required if use_type = STATIONARY_COMBUSTION or TRANSPORT |

**Rules:** fuel_type = OTHER requires text description. Generic "fuel" → not admissible at Tier A.

---

### 1.4 Renewable Energy Certificate (REGO / REC / GO)

| Field | Type | Admissibility |
|-------|------|---------------|
| certificate_type | Enum: REGO / REC / GO / OTHER | Compulsory |
| issuing_body | String | Compulsory |
| certificate_number | String (unique) | Compulsory |
| holder_name | String | Compulsory |
| vintage_year | Integer | Compulsory |
| quantity_mwh | Float | Compulsory |
| technology_type | String | Compulsory |
| generation_country | String | Compulsory |
| expiry_date | Date | Compulsory |

**Rules:** certificate_number must be unique in the platform. Duplicate application across periods → critical flag (double-counting).

---

## 2. Production Documents

### 2.1 Production Log / Batch Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_name | String | Compulsory |
| product_type | String | Compulsory |
| product_specification | String (grade/composition) | Compulsory |
| quantity_produced | Float | Compulsory |
| unit | String | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| process_stage | String | Compulsory |
| log_or_batch_reference | String | Compulsory |
| energy_consumption_total | Float | Optional |
| energy_unit | String | Conditional — required if energy_consumption_total present |

**Rules:** product_specification must be specific (e.g. "hot-rolled coil, grade S355, 6mm"). Generic category (e.g. "steel") → flagged.  
**Cross-validated against:** Material intake records, electricity/gas bills.

---

### 2.2 Material Intake Record

| Field | Type | Admissibility |
|-------|------|---------------|
| receiving_entity | String | Compulsory |
| receiving_site | String | Compulsory |
| supplier_name | String | Compulsory |
| material_type | String | Compulsory |
| material_specification | String | Compulsory |
| quantity | Float | Compulsory |
| unit | String | Compulsory |
| delivery_date | Date | Compulsory |
| delivery_note_reference | String | Compulsory |
| purchase_order_reference | String | Conditional — required if PO process exists |
| country_of_origin | String | Optional |
| supplier_invoice_reference | String | Optional |

**Cross-validated against:** Production logs, supplier invoices.

---

### 2.3 Bill of Materials

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| product_type | String | Compulsory |
| product_specification | String | Compulsory |
| bom_version | String | Compulsory |
| effective_date | Date | Compulsory |
| line_items | Array (material_name, quantity, unit, supplier optional) | Compulsory — min 1 line |
| total_mass_per_unit | Float | Optional |
| total_mass_unit | String | Conditional — required if total_mass_per_unit present |

**Rules:** Empty line_items array → not admissible.

---

### 2.4 Process Data Sheet

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_name | String | Compulsory |
| process_type | String | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| inputs | Array (type, quantity, unit) | Compulsory — min 1 input |
| outputs | Array (type, quantity, unit) | Compulsory — min 1 output |
| energy_consumption | Float | Optional |
| energy_unit | String | Conditional — required if energy_consumption present |
| emission_factors_cited | Array (source, value, unit) | Conditional — required if doc contains calculated emissions |

---

## 3. Logistics Documents

### 3.1 Freight Invoice

| Field | Type | Admissibility |
|-------|------|---------------|
| carrier_name | String | Compulsory |
| shipper_name | String | Compulsory |
| consignee_name | String | Compulsory |
| origin_city | String | Compulsory |
| origin_country | String | Compulsory |
| destination_city | String | Compulsory |
| destination_country | String | Compulsory |
| mode_of_transport | Enum: ROAD / RAIL / SEA / AIR / MULTIMODAL | Compulsory |
| shipment_weight | Float | Compulsory |
| weight_unit | String | Compulsory |
| shipment_date | Date | Compulsory |
| invoice_number | String | Compulsory |
| invoice_date | Date | Compulsory |
| distance_km | Float | Optional |
| container_reference | String | Optional |
| multimodal_leg_breakdown | Array (mode, distance per leg) | Conditional — required if mode_of_transport = MULTIMODAL |

**Rules:** MULTIMODAL requires leg-level breakdown (mode + distance per leg) for Tier A emissions calculation. Without it → cannot calculate accurately.  
**Cross-validated against:** Delivery notes (weights and parties), customs declarations (commodity weights).

---

### 3.2 Delivery Note / Consignment Note

| Field | Type | Admissibility |
|-------|------|---------------|
| shipper_name | String | Compulsory |
| consignee_name | String | Compulsory |
| delivery_date | Date | Compulsory |
| delivery_note_reference | String | Compulsory |
| line_items | Array (description, quantity, unit) | Compulsory — min 1 item |
| purchase_order_reference | String | Optional |
| freight_invoice_reference | String | Optional |

**Cross-validated against:** Freight invoice, material intake records.

---

### 3.3 Customs Declaration / Import Entry

| Field | Type | Admissibility |
|-------|------|---------------|
| importer_name | String | Compulsory |
| commodity_code | String (8-digit CN) | Compulsory |
| commodity_description | String | Compulsory |
| country_of_origin | String | Compulsory |
| country_of_dispatch | String | Compulsory |
| declared_weight | Float | Compulsory |
| weight_unit | String | Compulsory |
| declaration_reference | String (MRN) | Compulsory |
| declaration_date | Date | Compulsory |
| customs_procedure | String | Optional |
| declared_value | Float | Optional |
| currency | String | Conditional — required if declared_value present |

**Rules:** Must be 8-digit CN code. 6-digit HS codes → flagged, must be upgraded (insufficient for CBAM).  
**Cross-validated against:** Freight invoices, supplier invoices.

---

### 3.4 Bill of Lading

| Field | Type | Admissibility |
|-------|------|---------------|
| shipper_name | String | Compulsory |
| consignee_name | String | Compulsory |
| port_of_loading | String | Compulsory |
| port_of_discharge | String | Compulsory |
| commodity_description | String | Compulsory |
| gross_weight | Float | Compulsory |
| gross_weight_unit | String | Compulsory |
| bill_of_lading_number | String | Compulsory |
| date_of_issue | Date | Compulsory |
| vessel_name | String | Optional |
| container_numbers | Array | Optional |

**Cross-validated against:** Freight invoices (weight consistency).

---

## 4. Supplier and Procurement Documents

### 4.1 Supplier Invoice

| Field | Type | Admissibility |
|-------|------|---------------|
| supplier_name | String | Compulsory |
| buyer_name | String | Compulsory |
| invoice_number | String | Compulsory |
| invoice_date | Date | Compulsory |
| line_items | Array (description, quantity, unit, unit_price) | Compulsory — min 1 line |
| currency | String | Compulsory |
| total_value | Float | Compulsory |
| supplier_registration_number | String | Optional |
| purchase_order_reference | String | Optional |

**Cross-validated against:** Purchase orders, delivery notes.

---

### 4.2 Purchase Order

| Field | Type | Admissibility |
|-------|------|---------------|
| buyer_name | String | Compulsory |
| supplier_name | String | Compulsory |
| po_number | String | Compulsory |
| po_date | Date | Compulsory |
| line_items | Array (description, quantity, unit, unit_price) | Compulsory — min 1 line |
| currency | String | Compulsory |
| delivery_due_date | Date | Optional |

---

## 5. Emissions and Environmental Documents

### 5.1 Emissions Factor Documentation

| Field | Type | Admissibility |
|-------|------|---------------|
| source | Enum: DEFRA / IPCC_AR6 / GHG_PROTOCOL / ECOINVENT / SECTOR_SPECIFIC / OTHER | Compulsory |
| source_document_title | String | Compulsory |
| publication_year | Integer | Compulsory |
| reporting_year | Integer | Compulsory |
| activity_type | String | Compulsory |
| factor_value | Float | Compulsory |
| factor_unit | String (e.g. "kg CO2e per kWh") | Compulsory |
| ghg_included | Array (CO2, CH4, N2O, etc.) | Compulsory |
| citation_author | String | Conditional — required if source = OTHER |
| citation_publisher | String | Conditional — required if source = OTHER |
| citation_url_or_doi | String | Conditional — required if source = OTHER |

**Rules:** source = OTHER requires full citation (author, publisher, URL or DOI).

---

### 5.2 Carbon Footprint Report / LCA Document

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| report_title | String | Compulsory |
| methodology | Enum: GHG_PROTOCOL / ISO_14064 / EN_15804 / PAS_2050 / OTHER | Compulsory |
| system_boundary | String | Compulsory |
| data_year | Integer | Compulsory |
| publication_date | Date | Compulsory |
| total_co2e | Float | Compulsory |
| total_co2e_unit | String (kg or tonnes) | Compulsory |
| preparer_name | String | Compulsory |
| assurance_level | Enum: NONE / LIMITED / REASONABLE | Compulsory |
| assurance_body | String | Conditional — required if assurance_level ≠ NONE |
| scope_1_total | Float | Optional |
| scope_2_total | Float | Optional |
| scope_3_total | Float | Optional |

---

### 5.3 Waste Disposal Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_name | String | Compulsory |
| waste_type | String | Compulsory |
| waste_classification | Enum: HAZARDOUS / NON_HAZARDOUS | Compulsory |
| quantity | Float | Compulsory |
| unit | String (kg, tonnes, m³) | Compulsory |
| disposal_method | Enum: LANDFILL / INCINERATION_WITH_RECOVERY / INCINERATION_WITHOUT_RECOVERY / RECYCLING / COMPOSTING / TREATMENT / OTHER | Compulsory |
| contractor_name | String | Compulsory |
| contractor_licence | String (waste carrier licence) | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| record_reference | String (waste transfer note or consignment number) | Compulsory |

---

### 5.4 Water Use Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_name | String | Compulsory |
| water_source_type | Enum: MAINS / GROUNDWATER / SURFACE_WATER / RECYCLED / RAINWATER | Compulsory |
| quantity_m3 | Float | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| meter_reference | String | Optional |
| record_reference | String | Optional |

---

## 6. Agricultural Documents

### 6.1 Crop Yield Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_or_field_id | String | Compulsory |
| crop_type | String | Compulsory |
| crop_variety | String | Optional |
| area_hectares | Float | Compulsory |
| yield_quantity | Float | Compulsory |
| yield_unit | String | Compulsory |
| harvest_date | Date | Compulsory |
| season | String | Optional |
| certification_reference | String | Optional |

---

### 6.2 Fertiliser Application Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_or_field_id | String | Compulsory |
| product_name | String | Compulsory |
| nitrogen_content_percent | Float | Compulsory |
| phosphorus_content_percent | Float | Conditional — required for NPK fertilisers |
| potassium_content_percent | Float | Conditional — required for NPK fertilisers |
| quantity_applied_per_hectare | Float | Compulsory |
| application_rate_unit | String (kg/ha, litres/ha) | Compulsory |
| total_quantity_applied | Float | Compulsory |
| total_unit | String | Compulsory |
| application_date | Date | Compulsory |
| application_method | String | Optional |

**Rules:** nitrogen_content_percent is compulsory — N2O emissions calculated from N content. Without it, emissions calculation impossible and record cannot be used for agricultural Scope 3 or EUDR reporting.

---

### 6.3 Livestock Record

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | String | Compulsory |
| site_name | String | Compulsory |
| species | Enum: CATTLE / SHEEP / PIGS / POULTRY / OTHER | Compulsory |
| breed | String | Optional |
| average_herd_size | Float | Compulsory |
| period_start | Date | Compulsory |
| period_end | Date | Compulsory |
| feed_type | String | Optional |
| feed_quantity | Float | Optional |
| feed_unit | String | Conditional — required if feed_quantity present |
| record_reference | String | Optional |

---

## 7. Compliance and Regulatory Documents

### 7.1 CBAM Declaration

| Field | Type | Admissibility |
|-------|------|---------------|
| declarant_name | String | Compulsory |
| commodity_code | String (8-digit CN) | Compulsory |
| commodity_description | String | Compulsory |
| country_of_origin | String | Compulsory |
| production_period_start | Date | Compulsory |
| production_period_end | Date | Compulsory |
| quantity_tonnes | Float | Compulsory |
| embedded_emissions_tco2e | Float | Compulsory |
| embedded_emissions_per_tonne | Float | Compulsory |
| calculation_tier | Enum: TIER_1 / TIER_2 / TIER_3 | Compulsory |
| calculation_methodology | String | Compulsory |
| supporting_data_reference | String | Conditional — required for Tier 1 and Tier 2 |

**Rules:** Tier 1 or Tier 2 without supporting_data_reference → not admissible at Tier A (embedded figure unverifiable).

---

## 8. Certificates and Standards

### 8.1 Product Certificate (Organic, FSC, ISCC, RSPO, etc.)

| Field | Type | Admissibility |
|-------|------|---------------|
| certificate_holder_name | String | Compulsory |
| certificate_type | String | Compulsory |
| issuing_body | String | Compulsory |
| certificate_number | String | Compulsory |
| scope_of_certification | String | Compulsory |
| issue_date | Date | Compulsory |
| expiry_date | Date | Compulsory |
| audit_or_verification_date | Date | Optional |

**Rules:** expiry_date must fall within the reporting period. Expired certificate → critical flag regardless of other fields.

---

### 8.2 Environmental Management Certificate (ISO 14001, EMAS)

| Field | Type | Admissibility |
|-------|------|---------------|
| certificate_holder_name | String | Compulsory |
| standard | Enum: ISO_14001 / EMAS / OTHER | Compulsory |
| issuing_body | String | Compulsory |
| accreditation_body | String (e.g. UKAS) | Compulsory |
| certificate_number | String | Compulsory |
| scope | String | Compulsory |
| issue_date | Date | Compulsory |
| expiry_date | Date | Compulsory |

---

### 8.3 Chain of Custody Document

| Field | Type | Admissibility |
|-------|------|---------------|
| document_reference | String | Compulsory |
| product_type | String | Compulsory |
| custody_stages | Array (entity_name, role, quantity, unit, date, certificate_reference) | Compulsory — min 2 stages |
| origin_entity | String | Compulsory |
| final_entity | String | Compulsory |
| certification_standard | String | Compulsory |

**Rules:** Fewer than 2 custody_stages → not admissible. Unexplained volume losses between stages (beyond documented processing loss/waste allowances) → critical flag.

---

## 9. Types in the code without a v1.0 section

These four types have field definitions in `src/lib/extraction/field-definitions.ts` but no section in v1.0. v1.1 adopts the code's fields as written; the owner may change them. Types are left blank where v1.0 gave none.

### 9.1 Audit Report

| Field | Type | Admissibility |
|-------|------|---------------|
| auditor_name | — | Compulsory |
| auditee_name | — | Compulsory |
| audit_scope | — | Compulsory |
| audit_date | — | Compulsory |
| reporting_period_start | — | Compulsory |
| reporting_period_end | — | Compulsory |
| audit_conclusion | — | Compulsory |
| standard_applied | — | Compulsory |
| report_reference | — | Compulsory |
| material_misstatements | — | Optional |
| limitations_noted | — | Optional |

### 9.2 ESG / Sustainability Report

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | — | Compulsory |
| report_title | — | Compulsory |
| reporting_year | — | Compulsory |
| reporting_framework | — | Compulsory |
| publication_date | — | Compulsory |
| assurance_level | — | Compulsory |
| assurance_body | — | Conditional — assurance_level is not NONE |
| scope_1_co2e | — | Optional |
| scope_2_co2e | — | Optional |
| scope_3_co2e | — | Optional |
| total_energy_gwh | — | Optional |
| water_withdrawal_m3 | — | Optional |
| waste_generated_tonnes | — | Optional |

### 9.3 Land Use Certificate

| Field | Type | Admissibility |
|-------|------|---------------|
| entity_name | — | Compulsory |
| land_parcel_reference | — | Compulsory |
| land_use_type | — | Compulsory |
| area_hectares | — | Compulsory |
| issuing_body | — | Compulsory |
| certificate_number | — | Compulsory |
| issue_date | — | Compulsory |
| expiry_date | — | Compulsory |
| geographic_coordinates | — | Optional |
| certification_standard | — | Optional |

### 9.4 Supplier Questionnaire

| Field | Type | Admissibility |
|-------|------|---------------|
| supplier_name | — | Compulsory |
| responding_entity | — | Compulsory |
| reporting_period_start | — | Compulsory |
| reporting_period_end | — | Compulsory |
| response_completeness | — | Compulsory |
| methodology_stated | — | Compulsory |

**Rules:** a questionnaire response is always Declared: it is the supplier's own statement.

---

# Part B — Rules for the new sources (v1.1)

Each rule names the code that applies it and the tests that prove it.

### B1. Spreadsheets and exports a company made itself are Declared

A spreadsheet (`.xlsx`, `.xls`, OpenDocument, CSV) or a structured or legacy export (XML, JSON, EDI, dBase, a fixed-width table) that the company made itself is always **Declared** (owner decision O4, 13 December 2026), whatever it contains. It is not a third party's document, so nothing in it is document-verified. It is saved row by row through a column mapping a person confirms once per layout. Each row is an event; each mapped value is a figure or a fact; every other value is kept as a fact with its cell. A row whose figure has no date, or whose unit arbor does not know, is held back with the reason, without blocking the rest.

- Code: `src/lib/layer2/sheet-save.ts`, `src/lib/sheets/read-sheet.ts`
- Tests:
  - `src/lib/sheets/__tests__/sheet-rows.test.ts`: "makes each of file 19’s four deliveries an event with its figure, all Declared"
  - `src/lib/sheets/__tests__/sheet-rows.test.ts`: "holds back a row whose figure has no date, without blocking the rest"
  - `src/lib/sheets/__tests__/sheet-rows.test.ts`: "holds back a figure in a unit arbor does not know, saying which"
  - `src/lib/__tests__/admissibility-spec.test.ts`: "every row a spreadsheet or export saves is Declared"

### B2. Pictures, and values that cannot be read

A scan or photo is read with OCR on arbor's own servers. Every value read from a picture is marked for the person to check, at the confidence of the line it came from. A value from a line arbor was barely sure of is left **empty**, to be typed in from the picture: a value that cannot be recovered is marked unreadable, never guessed. Where a picture could make a figure a thousand times too big or small, both readings are shown. A figure the person types in, where the document gave nothing, is **Declared**, whatever file is attached. A figure that was read, with its text recorded, and confirmed by the person can still be **Verified** under Part A.

- Code: `src/lib/extraction/picture-fields.ts`, `src/lib/layer2/certification-policy.ts`
- Tests:
  - `src/lib/extraction/__tests__/picture-fields.test.ts`: "flags every value read from a picture, at its line’s confidence"
  - `src/lib/extraction/__tests__/picture-fields.test.ts`: "leaves a value from a line it was barely sure of empty, to be typed in from the picture"
  - `src/lib/extraction/__tests__/picture-fields.test.ts`: "says both readings of a figure a picture can turn a thousand-fold"
  - `src/lib/layer2/__tests__/certification-policy.test.ts`: "is Declared for a scan where the person typed everything"
  - `src/lib/layer2/__tests__/certification-policy.test.ts`: "stays Verified when the figure was read and the person corrected or added around it"

### B3. Typed facts

A fact (text, identifier, code, date, money or yes/no) follows the tier of its document under Part A, with these limits. A fact is never **Estimated**: there is no published default for one. A **Verified** fact needs its document and the text it was read from. A value a person typed in is **Declared**. Money is a decimal of at most four places with a three-letter currency code, and is never converted. Every fact is checked before any is written, so a bad one leaves nothing behind.

- Code: `src/lib/layer2/typed-writer.ts`
- Tests:
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "Estimated, which nothing in typed records produces"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "Verified with no source text"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "Verified with no document"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "stores a typed-in value as Declared"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "money in a made-up currency"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "money that is not a decimal"
  - `src/lib/layer2/__tests__/typed-writer.test.ts`: "checks every fact before writing anything, so a bad one leaves no event behind"

### B4. Legacy formats and text documents

EDI, dBase and fixed-width tables are exports, and fall under B1: always Declared. A Word document, a plain-text file or a saved email is read by the same labels as a PDF and judged under Part A as the kind of document it is; an email's attachment is read as a document of its own. A format is promised publicly only once it passes on real files (refocus rule 13; `src/lib/formats.ts`).

- Code: `src/lib/extraction/legacy-readers.ts`, `src/lib/extraction/text-documents.ts`, `src/lib/formats.ts`
- Tests:
  - `src/lib/__tests__/formats.test.ts`: "promises no format that is not claimed"
  - `src/lib/__tests__/admissibility-spec.test.ts`: "every row a spreadsheet or export saves is Declared"

### B5. "Is it yours?"

When the account holder, buyer or importer printed on a document is another organisation (a shortened form of the organisation's own name does not count), arbor asks: "This is addressed to X. Is it yours?" Nothing is saved until the person answers. **No** saves nothing. **Yes** saves the document and writes the answer as its own entry in the audit chain. The name still does not match the registered entity, which is a critical flag, so the records are **Declared**.

- Code: `src/lib/layer2/confirm/check.ts`, `src/app/api/documents/[id]/confirm/route.ts`, `src/lib/extraction/admissibility.ts`
- Tests:
  - `src/app/api/documents/[id]/confirm/__tests__/route.test.ts`: "asks whose it is, and writes nothing until answered"
  - `src/app/api/documents/[id]/confirm/__tests__/route.test.ts`: "saves once the person says it is theirs, with the answer as its own audit entry"
  - `src/app/api/documents/[id]/confirm/__tests__/route.test.ts`: "does not ask when the name is the organisation, however it is shortened"
  - `src/lib/layer2/__tests__/ownership-question.test.ts`: "asks when the account holder or buyer is another organisation"
  - `src/lib/extraction/__tests__/admissibility.test.ts`: "purchaser_name mismatch → CRITICAL entity mismatch flag"
