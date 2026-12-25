# Product Requirements Document
## arbor — Operational Data Infrastructure Platform
**Version:** 1.5
**Status:** Describes the product as it is on 21 December 2026 (refocus item 5.3). Anything not built says **later**; anything switched off says **Parked**.
**Principle:** Every requirement traces to a first principle. No feature exists without a reason rooted in the core problem.

> **Purpose.** arbor turns difficult source data (messy documents, faded scans and photos, spreadsheets, unstructured text and legacy exports) into structured records, each traceable to the original. The platform reads, a person confirms, and arbor certifies and stores. **The database is the product.** Work that does not serve this purpose is left out (the purpose rule in `CLAUDE.md`), and the order of work is set by `docs/refocus-todo.md`.
>
> **Parked** means switched off with its code and data kept; each one can be turned back on (`src/lib/switches.ts`, and `docs/archive/README.md` says how). The parked features are listed, with the reason for each, in the change log under 1.5.

---

## Table of Contents

1. [The Problem](#1-the-problem)
2. [The First Principle](#2-the-first-principle)
3. [What We Are Building](#3-what-we-are-building)
4. [The Most Valuable Asset](#4-the-most-valuable-asset)
5. [Who This Is For](#5-who-this-is-for)
6. [The Core Transformation](#6-the-core-transformation)
7. [The Simplicity Constraint](#7-the-simplicity-constraint)
8. [System Architecture](#8-system-architecture)
9. [Data Domains](#9-data-domains)
10. [Data Entity Model](#10-data-entity-model)
11. [Document Universe](#11-document-universe)
12. [Quality and Certification Framework](#12-quality-and-certification-framework)
13. [The Three-Layer System](#13-the-three-layer-system)
14. [Unit Conversion Engine](#14-unit-conversion-engine)
15. [The Relational Query Engine](#15-the-relational-query-engine)
16. [Statistical Modelling and Analytics](#16-statistical-modelling-and-analytics)
17. [The Supplier Portal](#17-the-supplier-portal)
18. [The Buyer Interface](#18-the-buyer-interface)
19. [The Database](#19-the-database)
20. [Audit and Traceability](#20-audit-and-traceability)
21. [Data Sharing and Export](#21-data-sharing-and-export)
22. [Commercial Model](#22-commercial-model)
23. [Data Liability](#23-data-liability)
24. [Phased Execution](#24-phased-execution)
25. [Non-Requirements](#25-non-requirements)
26. [CBAM Cases](#26-cbam-cases)

---

## 1. The Problem

A UK manufacturer receives a data request from their largest customer. The customer needs energy consumption, production output, and materials intake data for the last two quarters — for their own sustainability reporting. The manufacturer forwards it to their office manager. The office manager searches through three filing systems, two spreadsheets, and a folder of scanned invoices. Three days later they produce a spreadsheet. The figures are inconsistent with what they sent the same customer six months ago. Nobody notices. Nobody can check.

This is not an isolated failure. It is the normal operating condition for thousands of UK SMEs supplying goods and services across every sector.

**The data that exists is:**
- Fragmented across accounting software, spreadsheets, email attachments, paper records, and filing cabinets
- Inconsistent in units, formats, and definitions across sites, periods, and the customers asking for it
- Unverifiable — collected through manual reconstruction with no traceable source
- Rebuilt from scratch every time a customer, auditor, or regulator asks for it
- Different every time it is rebuilt, because no canonical version exists

**The consequence for SME suppliers:**
- Hours or days spent responding to each customer data request
- The same underlying operational data reconstructed differently for each customer
- No record of what was submitted, to whom, when, and from which source document
- Growing exposure as customer data requirements and regulatory obligations multiply

**The consequence for large company buyers:**
- Supplier data received as unverifiable spreadsheets with no source documentation
- The same supplier answering the same question differently across reporting periods
- No ability to query across their supply chain without chasing each supplier individually
- Decisions made on data quality that cannot be trusted

**The consequence for regulators and institutions:**
- No credible structured dataset of real supplier operational data exists at national scale
- Policy and compliance frameworks built on assumptions rather than verified activity data

The problem is infrastructure. No system exists that captures a company's operational reality once, structures it correctly, certifies its provenance, and makes it permanently available whenever anyone legitimately needs it.

---

## 2. The First Principle

**Operational data should be captured once, structured correctly, and remain permanently available for any legitimate use.**

A manufacturer's energy consumption in Q3 is a fact. It happened. It is recorded somewhere — in a utility bill, a production log, a meter reading. That fact should exist once, in one place, correctly structured, in a form that can answer any future question from any authorised party: a customer data request, a regulatory audit, an ESG disclosure, a benchmark comparison, an internal operational query.

Instead, it is currently reconstructed repeatedly, inconsistently, at cost, under time pressure, and with degrading accuracy each time.

Every product decision must be evaluated against this principle. The platform exists to make operational reality permanently accessible. Features that do not serve this are not built.

---

## 3. What We Are Building

arbor is a certified operational data repository for manufacturers, suppliers, and producers.

Companies submit the operational documents and files they already have: energy bills, production logs, delivery notes, invoices, certificates, spreadsheets, exports from their own systems, saved emails, and scans and phone photos. The platform reads the structured data from them, a person checks it, and arbor certifies its provenance and stores it permanently in a relational database with a cryptographic audit chain. It stores figures, and also the facts around them: suppliers, references, dates, money, products, sites and the lines of a document (Section 10).

When any authorised party — a customer, a supplier, an auditor, a regulator — needs that data, the company shares it directly from the store. The data is clean, structured, and provenance-certified. The receiving party uses it for whatever purpose they require: their own sustainability reporting, compliance submissions, supply chain due diligence, benchmarking, or operational analysis. The calculations happen in their systems. arbor holds the data.

**The platform does four things:**

1. **Reads** operational documents and files, and extracts structured data fields with confidence scores and source text
2. **Certifies** the provenance of every data point through a transparent three-tier trust system and a cryptographic audit chain
3. **Stores** every record permanently in a relational database, queryable across entities, periods, and domains
4. **Shares** structured data on demand to authorised parties in the format they need, with a unit conversion engine that makes data usable across different measurement systems

arbor does not perform sustainability calculations. It does not produce Scope 3 inventories or ESG disclosures. It holds the verified operational data that those calculations and disclosures require. The calculations happen elsewhere — in the customer's tools, their accountant's models, or regulatory systems. arbor is the data source, not the processing engine.

**CBAM is switched off** (owner's decision, 7 December 2026). When it is on, a confirmed customs declaration opens a CBAM case, and the UK HMRC return or the EU CBAM declaration is calculated by Nucleos, a separate, versioned engine that reads what arbor has certified and never writes back to it. While it is off, arbor still reads and stores customs declarations and supplier invoices itself, and opens no case. See Section 26.

---

## 4. The Most Valuable Asset

The database.

Not the portal. Not the extraction pipeline. Not the query engine. Those are the means of filling and accessing the database.

The database accumulates verified, document-backed, activity-level operational data from real companies across sectors and regions. Every record represents a real operational fact, a real source document, a real submission with traceable provenance.

**Why it is defensible:**
- It cannot be replicated by a competitor with engineering resources alone. It took years to fill.
- It improves with every additional record — completeness, accuracy, sector coverage, query usefulness
- Later, it can create a network effect: more contributors would make sector benchmarks more accurate (benchmarks are parked; Section 16)
- It becomes the foundation for institutional and government data partnerships that no software product alone can achieve
- A company's audit trail and data history create structural switching costs — leaving means abandoning a certified historical record

**The implication for every product decision:**
Every piece of work must get a new kind of source in, recover more of what a source contains correctly, store it structured with its link to the original, let a person check and correct it, get it out to where it is used, or keep those safe, correct and running. Anything that does none of these is left out (the purpose rule).

---

## 5. Who This Is For

### Primary users — Data contributors

**UK SME manufacturers and suppliers**
Companies with 5–249 employees across all sectors: manufacturing, processing, agricultural production, chemicals and logistics among them. Their operational data is already being generated — energy bills, production logs, delivery records, invoices. It is not being captured in any organised, accessible form.

What they need from arbor: one place where their operational data lives permanently, so they can answer any customer data request from records already on file, without reconstructing the same information repeatedly.

The person using the platform is typically an office manager, accounts administrator, or business owner. No sustainability background. No prior knowledge of emissions frameworks or regulatory requirements. The platform must be usable by this person without training.

**SME importers in CBAM sectors**
UK businesses importing steel, aluminium, cement, fertiliser, or hydrogen. Their customs declarations, freight invoices and supplier invoices contain the data their customers and regulators will need. arbor reads and stores these documents. The CBAM return itself is parked (Section 26).

**Agricultural producers and processors**
Farms, cooperatives, and agri-food processors whose customers — food and beverage companies, retailers — are increasingly requesting verified operational data on crop yields, inputs, land use, and processing. Currently answered informally or not at all.

### Secondary users — Data consumers

**Large company buyers and importers**
Manufacturers, retailers, and trading companies that need verified operational data from their supply chains — for their own sustainability reporting, for compliance submissions, for supply chain due diligence. They are the demand-side pressure that pulls SME suppliers onto the platform.

What they need from arbor: structured, certified data from each supplier, queryable across the supply chain, with provenance visible, without chasing each supplier individually by email.

**Corporate sustainability and procurement teams**
Teams responsible for supply chain data collection, ESG disclosure preparation, and regulatory compliance. They need verified, structured, auditable data at scale. Currently blocked by the quality and consistency of what suppliers provide.

**Auditors and verifiers**
Third-party verifiers who need structured, traceable data packages to verify corporate disclosures. An organisation can generate an audit package for its verifier (Section 20.4). The separate auditor and verifier portals are parked.

### Tertiary users — Institutional consumers (later; parked)

Government bodies, development finance institutions, trade associations, and sector regulators that need credible structured operational data at national or sector scale for policy, benchmarking, and emissions inventory purposes.

---

## 6. The Core Transformation

```
Fragmented documents in filing cabinets → Certified, permanently accessible operational data record
```

**Before:**
A small steel stockholder receives a data request from their largest customer. The customer needs energy consumption and production volumes for the last two quarters. The office manager searches through utility bills in one folder, production records in a spreadsheet, and delivery notes in an email archive. Three days later they send a spreadsheet. The figures cannot be verified. Three months later, a different customer asks for overlapping data. The process starts again. The figures are slightly different.

**After:**
The same office manager uploads the documents and files they already have — utility bills, delivery notes, production spreadsheets, a photo of a fuel receipt — to arbor. The platform reads them, extracts the data, flags anything uncertain, and asks for confirmation. Everything is stored with full provenance. When the first customer requests Q3 data, the office manager shares a structured, certified data record in seconds. When the second customer asks three months later, the same certified record is already there. It has not changed. It is the same fact it was the first time.

The company does not change its operations. It changes where its operational data lives.

---

## 7. The Simplicity Constraint

The platform's internal architecture handles eight data domains, typed records, a relational database, a cryptographic audit chain and a unit conversion engine. None of this complexity is visible to an SME user. If it is, the product has failed.

**The constraint, enforced at every phase:**

An SME user needs to understand exactly three things to use the product:
1. Upload the documents you already have
2. Check what the platform found in them
3. Share your data when a customer asks

Nothing else. Not domains. Not trust tiers. Not unit systems. Not frameworks. The platform handles all of that internally and surfaces only what requires the user's decision.

**How this is enforced:**

- Every screen has one primary action. If it has two, remove one.
- Every label is plain English. No technical jargon, no regulatory terminology, no acronyms without explanation.
- The user is never asked to categorise their own data. The platform categorises it. If uncertain, it asks one specific plain English question — not a menu of options. (The one exception: the first time a spreadsheet or export of a new layout arrives, the person matches its columns once; arbor remembers the layout.)
- If a feature requires an explanation to use, it is redesigned, not documented.
- Trust tier labels visible to the SME user are: **Verified** (Tier A), **Declared** (Tier B), **Estimated** (Tier C). The underlying architecture remains intact; the labels the user sees are plain English.
- The buyer-facing interface uses full technical detail — trust tiers, confidence scores, source text, domain classification — because buyers are sophisticated users who need that detail to make decisions.

**The test for every new feature:**
Could the office manager of a five-person steel stockholder, with no sustainability or data background, use this without asking for help? If the answer is no, the feature is not ready.

---

## 8. System Architecture

arbor is a three-layer system sitting on top of a relational database and an audit chain.

```
┌─────────────────────────────────────────────────────────┐
│  Layer 1 — Ingestion                                    │
│  Documents → structured fields + confidence + source   │
├─────────────────────────────────────────────────────────┤
│  Layer 2 — Storage and Certification                    │
│  Relational database + trust tier + audit chain        │
├─────────────────────────────────────────────────────────┤
│  Layer 3 — Access and Sharing                          │
│  Query engine + unit conversion + export formatting    │
└─────────────────────────────────────────────────────────┘
```

**Layer 1 — Ingestion**
Takes raw documents and files as input. Recognises the kind of document, extracts structured data fields, assigns confidence scores, and records source text. Assigns each figure to a data domain. Marks anything uncertain for human review. Writes nothing to the database until a person has checked it.

arbor reads with its own readers: the text layer of a PDF, OCR on its own servers for scans and photos (with a clean-up step for faded ones), and readers for spreadsheets, structured exports, Word, plain text and email. Paid AI is switched off (`AI_CALLS`); its code is kept behind the switch, and no model is called while it is off.

**Layer 2 — Storage and Certification**
The relational database. Every confirmed record is written with its full attribute set — entity, domain, value, unit, period, source text, confidence score, trust tier, extraction method, timestamp, and audit hash. Typed records (events, facts, suppliers, products, sites) are written the same way. Records are never overwritten. The HMAC audit chain links every record to the previous one. Any tampering breaks the chain.

**Layer 3 — Access and Sharing**
The query engine, unit conversion layer, and export formatter. Authorised parties find and read the records they need. The unit conversion engine converts stored values to the unit requested by the recipient. The export formatter structures the output for the receiving system — CSV or JSON from the screens, CSV, JSON or XML through the API, or a share within the platform.

**What is not in the architecture:**
There is no calculation engine in the three layers. They do not compute sustainability metrics, compliance figures, or emissions inventories. They store the operational facts that others use to compute those things. The distinction is absolute and enforced at the architecture level.

CBAM calculation, when CBAM is switched on, sits outside the three layers, in Nucleos (Section 26). Nucleos reads certified records over a service boundary and holds its own case state. It never writes to arbor's database, and none of its logic runs inside Layers 1–3. CBAM is switched off.

---

## 9. Data Domains

The platform organises all figures across eight domains. Every figure is assigned to exactly one domain. Domain assignment is handled by the platform from the field the figure was read for: no screen asks a person for a domain. (A developer sending figures through the API names the domain of each.)

| Domain | What it covers | Example data points |
|---|---|---|
| Energy | All energy inputs and consumption | Electricity kWh by period, gas consumption m³, fuel type and volume, renewable energy certificates |
| Materials | Raw material and input flows | Material type, quantity, grade or specification, supplier, country of origin |
| Production | Manufacturing and processing output | Product type, quantity, production period, process stage, yield rate, batch reference |
| Logistics | Movement of goods | Mode of transport, origin, destination, carrier, shipment weight, distance, date |
| Emissions | Directly reported emissions figures | CO2e figures as declared in submitted documents — not calculated by the platform |
| Agriculture | Land-based production inputs and outputs | Crop type, yield, area, fertiliser inputs, water use, harvest date |
| Waste and water | Disposal, treatment, and water flows | Waste type, quantity, disposal method, water source, volume |
| Compliance | Regulatory declarations and certifications | Customs declarations, regulatory filings, certificates, audit reports |

**Note on the Emissions domain:** This domain stores emissions figures that appear in submitted documents — a carbon footprint report, an emissions declaration, a certified LCA. It does not store figures calculated by the platform. arbor does not calculate emissions. It stores what companies have declared or had certified.

---

## 10. Data Entity Model

### 10.1 Figures

Every figure stored in the database (a `DataRecord`) has the following mandatory attributes. No record is written without all mandatory fields present.

```
entity_id          — the registered company the data belongs to
document_id        — the source document from which the data was extracted (null for manual entry)
data_point_id      — unique identifier for this specific record
domain             — one of the eight domains (assigned by platform at ingestion)
field_name         — the specific data field (e.g. total_consumption_kwh, product_quantity)
value              — the numeric or categorical value
unit_original      — the unit as it appeared in the source document
unit_stored        — the SI base unit in which the value is stored
value_original     — the value as it appeared in the source document before normalisation
period_start       — start of the period this data covers
period_end         — end of the period this data covers
source_text        — the exact verbatim text from the source document
confidence_score   — extraction confidence (1.00 = confirmed by a person, <1.00 = as read by arbor)
trust_tier         — A (document-verified), B (supplier-declared), C (default factor applied)
submitted_at       — timestamp of submission
submitted_by       — user account that submitted
extraction_method  — document_ai (read from the document by arbor's readers), manual_entry, or system_integration
superseded_by      — points to the record that replaced this one (null if current)
is_active          — false if superseded, true if current
audit_hash         — HMAC of all above fields, chained to the prior record's hash
```

**Storage normalisation:** All numeric values are normalised to SI base units on ingestion. The original value and unit are always preserved. The user always sees the value in the units they submitted. The stored SI unit enables cross-entity and cross-period querying without unit mismatch errors.

### 10.2 Typed records

A document holds more than figures. Beside each figure, arbor stores what the document says around it, as typed records. The design is `docs/design/typed-records.md`; the writer is `src/lib/layer2/typed-writer.ts`.

| Record | What it is |
|---|---|
| Event | One thing that happened, as one document records it: the document as a whole, or one line of it (a delivery line, an invoice line, a meter period, a spreadsheet row). It carries its period and an identity, so a later version of the same event supersedes it. |
| Fact | One value about an event or a document: text, an identifier, a code, a date, money, or yes/no. Money is kept exactly, as a decimal with its currency, and never converted. |
| Party | A supplier or other company named on documents. |
| Alias | Another name a person has confirmed is (or is not) the same party, product or site. A match is never made without a person. |
| Product | A product named on lines, matched by name or by a confirmed alias. |
| Site | A site, identified by its meter references. |

Each typed record carries the same provenance as a figure: its document, the text it was read from where there is one, its trust tier, who submitted it, and its own entry in the audit chain. A fact is never Estimated: there is no published default for one. Figures read from a line point at that line's event.

---

## 11. Document Universe

### 11.1 Kinds of document

A person can upload without choosing the kind of document. arbor recognises 13 common kinds by their wording (electricity and gas bills, fuel receipts, supplier and freight invoices, delivery notes, goods-in records, purchase orders, customs declarations, supplier emissions statements, renewable energy certificates, waste transfer notes and production logs; `src/lib/extraction/document-type.ts`). Where it is unsure, or disagrees with the kind chosen, it asks; for the other kinds below, the person chooses. Which fields are read for each kind, and which are compulsory, conditional or optional, is set by the admissibility spec and `src/lib/extraction/field-definitions.ts`.

- **Energy and fuel:** electricity bills, gas bills, fuel receipts, renewable energy certificates.
- **Production and materials:** production logs and batch records, material intake records, bills of materials, process data sheets.
- **Movement of goods:** freight invoices, delivery notes, bills of lading.
- **Buying and selling:** supplier invoices, purchase orders.
- **Customs:** customs declarations (read and stored; while CBAM is off, no case is opened).
- **Environment and compliance:** emissions statements and carbon footprint reports (stored as declared, never calculated), environmental and product certificates, chain of custody documents, audit reports, ESG reports, water and waste records.
- **Agriculture:** crop yield, fertiliser, livestock and land use records.
- **Anything else** is kept as Other, with its text, so nothing is lost.

A document type does not mean every figure in it is read.

### 11.2 Files and formats

arbor reads PDFs (with a text layer, or scanned), photos (JPEG, PNG, HEIC, TIFF), spreadsheets (Excel `.xlsx` and `.xls`, OpenDocument, CSV), structured exports (XML, JSON), legacy exports (EDI, dBase, and fixed-width tables in text files), Word documents, plain text and saved emails. A file arbor cannot read is refused with a plain English reason. Spreadsheets and exports are saved row by row, through a column mapping a person confirms once per layout; a company's own spreadsheets and exports are always Declared.

One register, `src/lib/formats.ts`, says how each format is read and what it has been tested on. It is built from the proofs that pass (`eval/arbor_messy/proofs.audit.ts`); CI fails if the two disagree. A format is promised publicly only once it passes on real files (refocus rule 13). Today the public site promises PDF only; the others wait for real samples (refocus item O2).

### 11.4 Universal quality checks — applied to every document

| Check | What is verified |
|---|---|
| Entity match | Company name on document matches the registered entity |
| Date validity | Document covers the stated period and is not expired |
| Unit consistency | All quantities use consistent units; any conversions are stated explicitly |
| Completeness | All compulsory fields for this document type are present; gaps are flagged |
| Internal consistency | Figures cross-reference correctly within the document itself |
| Source text capture | Exact verbatim text for every extracted field is recorded |
| Confidence score | Every field read carries a score; a person checks every figure before it is saved, and anything read with low confidence, or not read, is marked |
| Duplication check | The same file has not been submitted before (by its content), and the same figure for the same period is not stored twice |
| Cross-document validation | Where multiple documents cover the same activity, figures are compared |

---

## 12. Quality and Certification Framework

### 12.1 The three-tier trust system

Every data record carries a trust tier. This tier is permanent, visible to all authorised parties, and cannot be hidden or suppressed. The user-facing labels are plain English. The internal tier codes are used in the database schema and API.

| Internal tier | User-facing label | What it means |
|---|---|---|
| Tier A | Verified | Extracted from a submitted source document. Source text recorded. Document passed quality checks. Confidence at or above threshold, or manually confirmed. |
| Tier B | Declared | Entered directly by the user without an attached supporting document, or the document failed one or more quality checks that did not prevent submission. |
| Tier C | Estimated | No company-specific data available. A published default reference value has been applied. Source cited. Always labelled as estimated. Never presented as actual activity data. Nothing produces Estimated records while CBAM is off. |

A figure a person types in, where the document gave nothing, is Declared whatever file is attached. A company's own spreadsheets and exports are always Declared. The tier follows these rules (`src/lib/layer2/certification-policy.ts` and the admissibility spec); nobody picks it.

### 12.2 Tier upgrade pathway

A Tier B record upgrades to Tier A when a supporting document is subsequently submitted and passes quality checks for the same entity, field, and period. A Tier C record upgrades to Tier B on direct declaration and to Tier A on document submission. Original records are never deleted — they are superseded and the audit chain preserves all versions.

The upgrade happens by supersession: the new record replaces the old one for the same event, field and period. A plain English prompt to upload a supporting document is later in the workspace (it appears today on the API keys page and on the parked request form).

### 12.3 Cross-document validation

Where two or more documents cover the same entity, field, and period, the platform cross-checks the extracted values.

- **Within tolerance:** figures agree within the defined tolerance for this field type. Record passes silently.
- **Discrepancy flagged:** figures differ beyond tolerance. User is shown both values in plain English with their source texts. User resolves or accepts the discrepancy with a note.
- **Accepted:** discrepancy recorded in audit chain with the user's note.
- **Resolved:** corrected document submitted. Original records superseded, not deleted.

Cross-validation failures are never silent and never presented in technical language.

### 12.4 Third-party audit package

On demand for any entity and period (where the organisation's plan allows it), the platform generates a structured audit package containing: all data records for the scope, source documents for Tier A records, confidence scores, source text extracts, the full audit chain, and a cross-validation report. The package is designed to be handed directly to an accredited third-party verifier without further manual preparation.

---

## 13. The Three-Layer System

Every operation in the platform belongs to exactly one layer. Layers do not mix.

### Layer 1 — Ingestion
**Input:** Raw documents and exports: PDF, photos, spreadsheets (Excel, OpenDocument, CSV), XML, JSON, EDI, dBase, Word, plain text and saved emails. How each is read, what it has been tested on, and which are promised publicly is kept in one register, `src/lib/formats.ts`: a format is promised only once it passes tests on real files (refocus rule 13).
**Output:** Structured data fields with confidence scores, source text, and domain assignment

Rules:
- Any AI lives here only (and paid AI is switched off)
- Always outputs confidence score and exact source text for every field read
- Every figure is checked by a person before any record is written; fields read with low confidence, or not read, are marked
- A file arbor cannot read is refused with a plain English reason — never partially processed
- Domain assignment happens here — users never assign domains manually
- No record is written to the database until Layer 1 output has been reviewed and confirmed
- Layer 1 reads no database and writes none

### Layer 2 — Storage and Certification
**Input:** Confirmed structured fields from Layer 1, confirmed spreadsheet rows, or figures sent through the API (Declared)
**Output:** Permanent, certified, immutable data records in the relational database

Rules:
- Every record is written with the full entity model from Section 10
- Every record is immediately linked to the audit chain via HMAC hash
- Records are never overwritten — corrections create new records that supersede the original
- Trust tier is assigned at write time and cannot be changed without creating a new record
- Unit normalisation to SI base unit happens at write time

### Layer 3 — Access and Sharing
**Input:** Authorised queries against the relational database
**Output:** Structured data in the requested format, with unit conversion applied

Rules:
- No modification of stored data — Layer 3 is read-only
- Unit conversion happens here, on output, not on stored data
- Trust tier and plain English certification label travel with every data point in every output
- Export format adapts to the recipient's needs — the underlying data does not change
- No calculation logic in Layer 3 — it translates and formats, nothing more

---

## 14. Unit Conversion Engine

The unit conversion engine is part of Layer 3. It serves a single purpose: making stored data usable by recipients who work in different measurement systems, without any change to what is stored.

### 14.1 How it works

Data is stored in SI base units. When a buyer or customer requests data, they specify the unit they need. The conversion engine converts the stored value to the requested unit before sending. The original stored value and unit remain unchanged.

Example: a supplier's gas consumption is stored as MJ. A buyer's system expects therms. The engine converts on output. The stored record remains in MJ.

### 14.2 Supported conversions

| Dimension | Stored unit | Convertible to |
|---|---|---|
| Energy | MJ | kWh, MWh, GWh, GJ, BTU, therms, toe, kcal |
| Mass | kg | tonnes (metric), g, lbs, short tons, long tons, oz |
| Volume | m³ | litres, ml, gallons (UK), gallons (US), barrels, ft³ |
| Area | m² | hectares, acres, km², ft², yd² |
| Distance | km | miles, nautical miles, m |
| Emissions | kg CO2e | tonnes CO2e, g CO2e, lbs CO2e |

### 14.3 What the conversion engine does not do

The conversion engine converts units of measurement. It does not:
- Convert between different physical quantities (e.g. energy to emissions)
- Apply emission factors
- Perform any calculation that changes the meaning of the data
- Derive a new value from stored values

Any conversion that requires a factor, a formula, or domain knowledge is a calculation. Calculations are not performed by arbor.

### 14.4 Conversion transparency

Every converted value shared with a recipient includes: the original stored value and unit, the converted value and unit, and the conversion factor applied. The recipient always knows what the original figure was.

---

## 15. The Relational Query Engine

The relational query engine is the core of Layer 3. It allows authorised users to query structured records across entities, domains, periods, and fields.

### 15.1 What it enables

**A company's own data:** the Records screen has one search across suppliers, products, lines, references and figures, each with its trust label, and filters by domain, period, trust tier, supplier, product, site and reference. The same filters drive exports and the API.

**Data shared with a buyer:** through the API (`/api/v1/supply-chain`), a buyer reads the records each supplier has granted, as far as the grant reaches, and lists the supplier and domain pairs with no records, or only Estimated ones, for a period (gap queries). The supply-chain screens are parked (Section 18).

**History:** every record keeps the records it superseded, and each document's history is on Uploads.

**Later or parked:** asking questions of the records in plain words is parked; period-over-period views are later.

### 15.2 Query rules

- Every query is scoped to what the requesting user is authorised to see
- Entity-scoped data is only accessible to the entity and to parties the entity has explicitly authorised
- Buyers can only query supplier data that the supplier has shared with them
- Query results include trust tier labels on every record — data quality is always visible
- No query result removes or suppresses provenance information

### 15.3 What the query engine does not do

The query engine retrieves and presents stored records. It does not aggregate records into calculated outputs (e.g. total emissions). It does not apply weights, factors, or formulas to retrieved records. Aggregation and calculation are the responsibility of the party receiving the data.

---

## 16. Statistical Modelling and Analytics

**Parked.** Sector benchmarks, the privacy maths behind them, the consent that feeds them, and the institutional page that sells them are switched off (the `benchmarks` switch); stored consents stay as given. The completeness and coverage dashboards were retired when the workspace replaced the dashboard (refocus 4H); what remains is the summary on the Overview, the per-document history on Uploads, and the gap query in the API (Section 15).

If benchmarks return, the rules written for them stand: read-only statistical summaries of stored records, never emission factors or calculations; no benchmark from fewer than 10 entities; no individual entity identifiable in any aggregated output.

---

## 17. The Supplier Portal

### 17.1 Purpose

The supplier portal is where operational data enters the platform. The design principle is zero required knowledge. A user who does not know what a data domain is, has never heard of embedded emissions, and has no sustainability background must be able to complete the core workflow without assistance or documentation.

If a user needs to ask for help to complete a task, the task must be redesigned.

### 17.2 Onboarding — plain English first

Before asking for any document, the platform explains in plain English what arbor does, why the user is here, and what they will do — in three sentences or fewer. Then it asks them to upload their first document.

No jargon. No regulatory context. No mention of frameworks, categories, or compliance requirements on the onboarding screen.

### 17.3 How a company starts

A company is invited to the pilot, signs up, and builds its own data record from the documents and files it already has. When a customer asks for data, the company shares records with them (Section 21).

**Parked:** the customer-requested mode, in which a buyer sends a data request and the supplier answers through a scoped form (the `buyer-network` switch).

### 17.4 Document upload flow

1. Uploads asks for files in plain English and lists what arbor reads.
2. The user uploads documents: drag and drop, several at once, up to 50 MB each. No file type knowledge required. Documents can also arrive by email at the organisation's own upload address, once arbor's email domain is set up (later: owner item O6).
3. arbor recognises the kind of document (Section 11.1). If confident, it proceeds; if not, it asks one plain English question.
4. Reading runs. A file that repeats an earlier one, or a PDF that holds several documents, is pointed out.
5. Results are shown as a plain English field list: what was found, and the text each was read from. Anything uncertain or not read is marked.
6. The user confirms or corrects. A spreadsheet or export of a new layout first asks the user to match its columns, once.
7. arbor confirms in plain English that the document has been saved.
8. Checks inside the document and across documents run as it is read; anything they find waits in the review list on Records.

### 17.5 Typing a value in

Where the document does not give a figure, the user can type it in while checking the document. It is saved as Declared. Typing a figure in with no document behind it is parked (the `manual-entry` switch), because it breaks the link to an original; developers can still send figures through the API, as Declared.

### 17.6 What the SME supplier sees

One workspace, the same menu for every role:

**Overview** (home): what needs urgent attention first (overdue deadlines, documents that could not be read, saved figures with a problem, possible duplicates, documents waiting, emailed files not taken in), each with its own button; then documents stored, figures saved, suppliers and products found; the last 30 days beside the 30 days before (documents saved, values arbor read rather than a person typed, the middle time from upload to saved) and the oldest document waiting; how well backed the saved figures are (the share Verified, Declared, Estimated); what the data covers (each kind of data, up to which month, how many figures); what is shared (share links open, organisations with access); and the latest documents. Every number is measured, never estimated.

**Uploads:** adding files, notices about emailed files, and the history of every document.

**Records:** one search across everything stored (by supplier, product, line, reference or figure); then "To review", everything waiting for a person, each with the reason in plain words (columns to match, could not be read, same file as an earlier one, may repeat a figure already saved, figures to check), with one dropdown to show a single kind of problem (duplicates among them) or a single kind of document; then the saved figures, with filters folded away until wanted. What the figures mean, trends and the audit package are quiet links at the foot.

**Export:** downloads, share links and access granted to customers.

**Settings:** the organisation, the user's profile and two-factor sign-in, API keys, webhooks, integrations and single sign-on. arbor staff also reach their own pages (enquiries, supplier-name matches) from here; they are not on the menu.

No domain codes or tier codes on supplier screens.

### 17.7 What happens invisibly

Domain assignment, trust tier assignment, confidence scoring, SI unit normalisation, cross-document validation, audit chain entry. All of this happens without the user seeing it. A technical view is available to the user on request but is not surfaced by default.

---

## 18. The Buyer Interface

### 18.1 Purpose

The buyer interface serves large company buyers and corporate teams who need structured, certified operational data from their supply chains. These are sophisticated users. The buyer interface uses full technical detail because that detail is what they need to assess data quality and make decisions.

### 18.2 Core functions

**Shared records:** a supplier grants a buyer access to domains, periods and, optionally, fields, or sends a share link. The buyer sees exactly what was shared, with trust tier, confidence, source text and domain on every record. Through the API, the buyer can confirm or dispute a figure, and the supplier is told.

**API:** buyers read granted records and list gaps through `/api/v1/supply-chain` (Section 15), and receive webhooks when access is granted or revoked and when a shared record is superseded.

**Parked** (the `buyer-network` and `nl-query` switches): the supply-chain map and its readiness score, sending data requests and questionnaires, and asking questions in plain words. Assembling a data set across the supply chain is done through the API; the buyer's own tools perform whatever calculations their frameworks require.

---

## 19. The Database

### 19.1 Structure

**Entity-scoped records:** A company's own data, fully accessible to them and to parties they have explicitly authorised. Private by default. Shared only by deliberate action.

**Aggregated and anonymised analytics:** parked (Section 16).

### 19.2 Relational structure

The database is relational. Records are structured for efficient querying across the following dimensions:
- Entity (company)
- Domain (one of eight)
- Field (specific data point within a domain)
- Period (start and end date)
- Trust tier (A, B, or C)
- Document (source document)
- Submission timestamp

Any combination of these dimensions can be queried by an authorised user.

### 19.3 Data governance

- Entity-scoped data is never included in aggregated outputs without explicit consent, granted at onboarding and revocable at any time
- Aggregated outputs are computed from a minimum of 10 entities — no output below this floor
- Anonymisation is verified before any aggregated dataset is released externally
- Later: a data governance committee reviews and approves aggregated data use rules before any aggregated product launches

---

## 20. Audit and Traceability

### 20.1 The audit chain

Every data record, and every typed record (Section 10.2), is linked by a cryptographic HMAC chain. Each entry's hash includes the hash of the previous entry for that entity. No record can be altered without breaking the chain. The chain is verifiable on demand for any entity and any period.

This is invisible to the SME user. It is the technical guarantee that underpins the Verified status of every Tier A record.

### 20.2 Traceability requirement

Every data record shared with any authorised party must carry:
- The specific record identifier
- The source document reference (Tier A) or declaration event reference (Tier B)
- The exact source text (Tier A)
- The confidence score at extraction
- The trust tier
- The submission timestamp
- The audit chain reference

Provenance information cannot be stripped from any shared record.

### 20.3 Version control

Records are never overwritten. When a record is corrected or superseded:
- The original is preserved with its original timestamp and hash
- A new record is created with the updated value
- The supersession relationship is logged
- Both versions are visible in the audit chain
- The entity and any authorised buyers are notified of the correction

### 20.4 Audit package

On demand, the platform generates a structured audit package for any entity and period containing: all records, source documents index, confidence scores, source text, full audit chain, and cross-validation report. Designed for handoff to a third-party verifier without further preparation.

---

## 21. Data Sharing and Export

### 21.1 Sharing within the platform

A supplier authorises a buyer to access specific domains and periods from their entity-scoped record. The authorisation is:
- Explicit — requires a deliberate action by the supplier
- Scoped — covers only what the supplier specifies (domain, period, fields)
- Revocable — the supplier can withdraw access at any time
- Logged — every authorisation is recorded in the audit chain; a revocation is recorded on the grant, with its date, and the buyer is notified (recording revocations in the chain is later)

The buyer sees the shared records with full provenance visible. The supplier sees what they have shared and with whom. A share link sends a fixed set of records to someone without an account.

### 21.2 Export formats

Records can be exported in the following formats. The underlying data does not change — the format adapts to the recipient's needs.

- **CSV** — from the screens and the API: records with all attributes, or the facts alone, for spreadsheets and other tools
- **JSON** — from the screens and the API: records with the facts and events that go with them
- **XML** — from the API
- **Share** — within the platform: an access grant to an authorised buyer, or a share link

Every export includes trust tier labels and provenance references on every record. These cannot be removed.

### 21.3 What arbor does not produce

arbor does not produce:
- Regulatory submission files (the CBAM return and declaration, Section 26, are switched off)
- Scope 3 inventories or GHG Protocol outputs
- ESG disclosure documents
- Carbon footprint calculations
- Compliance certificates

These outputs are the responsibility of the party receiving the data. arbor provides the certified operational data those outputs are built from. The calculations and formatting for regulatory or disclosure purposes happen in the recipient's own tools or their advisors' tools.

---

## 22. Commercial Model

arbor is in a private pilot: access is by invitation, terms are agreed with each organisation, and every pilot organisation is uncapped. The plans below are what is planned for after the pilot; none can be bought yet. Their limits are already set in `src/lib/plan-limits.ts`, which the pricing page reads.

### 22.1 Free tier — the onboarding mechanism

Answering a customer is always free for a supplier: sharing records touches no plan limit. The Starter plan keeps up to 5 records and no documents.

The reasoning: buyers pull suppliers onto the platform. If suppliers face any cost to answer, adoption stalls. (Customer data requests themselves are parked, so today a supplier answers by sharing records.)

### 22.2 Supplier subscription — paid tier

Suppliers who keep their own documents and records pay a subscription, by company size:
- Micro (under 10 employees): £29/month, up to 500 active records
- Small (10–49 employees): £79/month, up to 2,500 active records
- Medium (50–249 employees): £149/month, up to 10,000 active records. Multi-user access for this plan is later: today a second person joins an organisation only through single sign-on.

### 22.3 Buyer subscription

Buyers pay by the number of distinct supplier organisations connected to them:
- Standard (up to 25 suppliers): £299/month
- Growth (up to 100 suppliers): £599/month
- Enterprise (unlimited suppliers): £1,499/month

### 22.4 Audit package generation

Generating an audit package is gated by plan (`allowsAuditPackage`). Charging per entity per period is later, when billing exists.

### 22.5 Sector analytics, benchmarks and institutional data partnerships

Parked (Section 16).

---

## 23. Data Liability

### 23.1 What arbor certifies

arbor certifies the following for every Tier A data record:
- A specific document was submitted by a specific registered entity
- On a specific date and time
- A specific value was extracted from a specific piece of text in that document
- The confidence score at extraction was X
- No subsequent alteration has been made without a new record being created and the original preserved
- The audit chain is unbroken

This is provenance certification. It is not truth certification.

### 23.2 What arbor does not certify

arbor does not certify that:
- The submitted document accurately reflects the entity's real-world operations
- The figures in any submitted document are correct
- Any output produced by a third party using arbor data is accurate or compliant
- The entity has met any regulatory requirement
- A CBAM return or declaration produced through Section 26, when CBAM is switched on, is complete or correct for filing. The importer or their declarant reviews and files it, and remains responsible for it

The entity remains solely responsible for the accuracy of whatever they submit. The party using arbor data for any calculation, compliance submission, or disclosure is solely responsible for the correctness of that output. arbor provides certified data provenance — nothing more.

### 23.3 User acknowledgement

At onboarding every entity acknowledges in plain English: "arbor organises and certifies your business documents. It does not check whether your documents are accurate. You are responsible for ensuring the information you submit is correct." This acknowledgement is recorded in the audit chain.

### 23.4 Error handling

When an extraction error is identified: the original record is preserved with its original hash, a corrected record is created, the correction is logged in the audit chain with the reason, and both the submitting entity and any authorised buyers are notified. arbor does not silently correct errors. Every correction is visible and auditable.

---

## 24. Phased Execution

The order of work is `docs/refocus-todo.md`: phases with gates, each signed by the owner before the next begins. The original Phase 1–3 plan of versions 1.3 and 1.4 is replaced by it.

**Where it stands (21 December 2026):**
- Phases 0–3 (scope, measurement, parking, archiving) are done and signed.
- Phase 4 (fixes, file formats, typed records, free OCR, organising, checks, getting data out, one workspace) is built. Gates 4F and 4H wait on real documents (O2) and real users (4H.8, 4H.9).
- Phase 5 (proving it) is under way: the formats list follows the proofs, the security review and the backup round trip are done, and the public site's claims each have a test.

**Success criteria still to be shown, later:**
- An SME with no data background uploads a document and has a record stored within 10 minutes of signing up (measured on real sign-ups; 4H.8).
- The real-document targets of refocus item 1.7, on a held-out real set (5.9).
- Zero cases of a record shared with the wrong trust tier label.

---

## 25. Non-Requirements

**A calculation engine in the three layers.** arbor's own layers do not calculate sustainability metrics, emissions figures, compliance liabilities, or any derived output. arbor holds the operational data that others calculate from. This is not a limitation — it is the architecture.

**Paid AI or OCR without the owner's say-so.** arbor reads with free readers on its own servers. The Claude key and the code that uses it are kept, switched off.

**Scope 3 inventories or ESG reports.** arbor does not produce disclosure outputs. It provides the certified data those outputs require. The output is the responsibility of the entity or advisor producing it. CBAM is the single regulatory output arbor has produced, only through Nucleos (Section 26), and it is switched off.

---

*This document is a living specification. Every addition requires a stated first principle. Every removal requires a stated reason.*

---

## 26. CBAM Cases

> **Switched off** (owner's decision, 7 December 2026; refocus 2.2–2.4). This section describes the design for when it is switched on. While it is off: arbor reads and stores customs declarations and supplier invoices itself, opens no case, and calls no part of Nucleos; the CBAM pages, routes, the supplier emissions form and the CBAM settings are parked (the `cbam` switch). Nucleos stays in the repository unchanged.

### 26.1 Why it exists

UK and EU importers of iron and steel, aluminium, cement, fertilisers and hydrogen must account for the embedded emissions of those goods. The EU also covers electricity; the UK does not. The customs declarations, supplier invoices and supplier emissions figures that report needs are exactly the documents arbor already certifies. Producing the return from them serves the first principle directly: the same certified records answer the regulator, with no reconstruction.

### 26.2 How it is divided

| arbor | Nucleos |
|---|---|
| Login, documents, text extraction, review, provenance, trust tiers, the audit chain | Customs-declaration parsing, CBAM scope, emissions method selection, carbon price relief, free allocation, the return and declaration builders |
| Writes every certified record | Never writes to arbor's database; results return over the boundary and arbor writes them |
| Decides who may see a case: every case is owned by the arbor organisation whose confirmed document opened it | Holds case state arbor has no model for: cases, goods lines, emissions selections |

Nucleos is versioned. A published golden set freezes what it calculates, and a change to a result is a deliberate, reviewed release.

### 26.3 The flow

1. **Scope check.** Before any document, the user can ask whether a commodity code falls within CBAM, with a default emissions estimate where one exists.
2. **Case.** Confirming a customs declaration opens a case, or returns the existing case for the same importer and quarter. A goods line is created for each commodity code. If the handoff fails, the document stays certified and the user can resume the case from where it stopped; it is never recertified.
3. **Supplier emissions.** For each goods line, the importer can send the overseas supplier a link to a plain English form. The supplier needs no account.
4. **Carbon price relief.** Where a carbon price was paid in the country of origin, the importer records a claim against the goods line.
5. **Return.** The case produces the HMRC return (JSON or PDF) for the UK regime, or the EU registry XML declaration for the EU regime, never both.

### 26.4 Two axes, never conflated

Every goods line carries two separate facts:

- **Trust tier** (Verified / Declared / Estimated), from Section 12: how far the record's origin can be trusted.
- **Emissions method** (Actual / Estimated / Default), from Nucleos: which emissions value entered the calculation.

Neither is derived from the other. The emissions method is never called a tier, in code, schema or copy.

### 26.5 Rules

- A case, goods line, claim or supplier link is visible only to the organisation that owns the case.
- Human confirmation of a figure does not make an estimated source actual. A goods line reaches Verified only by the rules of Section 12 and the admissibility spec, including recorded source text.
- A confirmed document is not a complete case, and a complete case is not a fileable return. The interface shows document state, handoff state and return readiness separately.
- A return lists the gaps that block it separately from advisory ones.

---

## Change log

**1.5 (21 December 2026, refocus 5.3).** Rewritten to describe the product as it is. Purpose: turn difficult source data into structured records, each traceable to the original.
- **Formats** (Sections 11.2, 13): spreadsheets, `.xls`, OpenDocument, XML, JSON, EDI, dBase, Word, text, saved emails, scans and photos are read; a format is promised publicly only once it passes on real files.
- **Typed records** (Section 10.2): events, facts, suppliers, their other names, products and sites, each with its own chain entry.
- **Reading** (Sections 8, 13): paid AI switched off; arbor's own readers and free OCR on its own servers.
- **Workspace** (Section 17.6): Overview, Uploads, Records, Export and Settings replace the dashboard, the upload page and the documents list (named and laid out so by the owner on 25 December 2026).
- **Phases** (Section 24): replaced by `docs/refocus-todo.md`.
- **Parked, each with its reason** (switched off with code and data kept; `src/lib/switches.ts`):
  - **CBAM cases and returns** (`cbam`; Section 26): a downstream compliance product, switched off entirely by the owner (D3). Customs declarations and supplier invoices are still read and stored.
  - **Buyer data requests, questionnaires and the supply-chain page** (`buyer-network`; Sections 17.3, 18): collecting data from a supplier network is a different workflow from converting data. Share links, access grants and the API stay.
  - **Sector benchmarks and the institutional page** (`benchmarks`; Sections 16, 19, 22.5): selling insights is a different business from converting data.
  - **Auditor and verifier portals** (`assurance-portals`; Section 5): the audit package, each organisation's audit chain and public verification stay.
  - **Definition agreements and data stewards** (`definition-agreements`): agreeing the wording of a figure with another company is not conversion. Definitions themselves stay.
  - **Asking questions in plain words** (`nl-query`; Section 15): search on top of the data rather than conversion; the search on Records replaces it.
  - **Typing a figure in with no document behind it** (`manual-entry`; Section 17.5): it breaks the link to an original. Typing a value in while checking a document stays.
  - **Confidence learning** (`confidence-learning`; the nightly calibration jobs): they ran on no data while AI is off. Corrections are still recorded as future training data.
  - **Directory sync** (`scim`): single sign-on stays; an administrator deactivates leavers by hand.
  - **The schema-inference admin experiment** (`schema-inference`): rebuilt properly as the spreadsheet column mapping (refocus 4B.5).

**1.4 (September 2026).** CBAM added as the one regulatory output, produced by Nucleos outside the three layers (Sections 3, 8, 21.3, 23.2, 25, 26). Moved into the repository as `docs/PRD.md`.

**1.3 (June 2026).** Foundation draft.

**Document version:** 1.5
**Last updated:** 21 December 2026
