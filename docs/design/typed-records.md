# Records that hold more than numbers

Refocus to-do **4C.1**. Status: **approved by the owner on 9 December 2026 (O5)**. Written the same day. The tables are created in 4C.2 (migration `20261210000000_typed_records`).

The approach is already decided (D4): `DataRecord` stays exactly as it is for measurements, and new typed records sit beside it. This document says how. It starts from section 7 of `eval/arbor_messy/REPORT.md` and answers the six questions 4C.1 asks.

## Why now

A spreadsheet row, a delivery line or a meter period has to become its own record. Today a record is matched to an earlier one by **entity, domain, field and exact period** (`src/lib/layer2/confirm/write.ts`). So:

- two deliveries on the same day replace each other, and confirm refuses the same field twice in one period;
- two sites' bills for the same month collide (test cases 06 and 07).

On top of that, a supplier name, an invoice number, a date or a commodity code has nowhere to go: `DataRecord` needs a number, a unit and a period. 4B.5–4B.7 (spreadsheets), 4D (scans) and 4E (line items, matching) all build on this design.

## The model

Six new tables, all additive. Nothing existing changes shape except one optional column on `DataRecord`.

| Table | One row is | Key fields |
|---|---|---|
| `Event` | One thing that happened, as one document records it: a delivery line, a meter period, a purchase, an import item, a spreadsheet row | `entityId`, `documentId`, `lineIndex`, `kind`, `periodStart`, `periodEnd`, `identity` (below), optional `partyId`, `productId`, `siteId`, `sourceRef`, `isActive`, `supersededById` |
| `Fact` | One typed value that is not a measurement: a name, a reference, a date, a code, an amount of money, yes/no | `entityId`, `documentId`, optional `eventId`, `name` (the field), `valueType` (`TEXT`, `DATE`, `IDENTIFIER`, `CODE`, `MONEY`, `BOOLEAN`), one typed value column, `currency` for money, `sourceText`, `sourceRef`, `confidenceScore`, `trustTier`, `extractionMethod`, `isActive`, `supersededById`, `auditHash`, `submittedAt`, `submittedById` |
| `Party` | A supplier, customer, carrier or installation **as one organisation knows it** | `ownerEntityId`, `name`, `identifiers` (VAT, EORI, company number) |
| `Product` | A product or material as one organisation knows it | `ownerEntityId`, `name`, `code` |
| `Site` | A site or meter point as one organisation knows it | `ownerEntityId`, `name`, `meterRefs` |
| `Alias` | Another way a document writes a party, product or site, confirmed by a person | `ownerEntityId`, `kind`, `targetId`, `text`, `confirmedById` |

`DataRecord` gains one optional column, `eventId`. A measurement read from a line belongs to that line's event; every record written before this has none.

`sourceRef` says where a value came from, in the shape the reader saw it:
- **page and box** for a PDF or a scan;
- **sheet and cell** for a spreadsheet (for example `Deliveries Q1`, `E7`);
- **character span** for an email or text;
- **path** for XML or JSON;
- **line and columns** for fixed-width text.

It is JSON, so new readers add shapes without a migration.

Money is a `Fact`, never a `DataRecord`: it has no SI unit, and converting currency would be a calculation.

## 1. Certification, tier, supersession and withdrawal

Typed facts follow the same rules as figures:

- **Written only at confirm**, after a person has seen them (rule 5), in **one transaction** with the event and its measurements (4C.3): all together or none.
- **The tier is decided at write time** by the same admissibility rules. A value read from the document with source text, in a document that passed its checks, is Verified. A value typed in, or one from a document that failed a check, is Declared. Nothing in this design produces Estimated.
- **The tier cannot change** without a new row, as today.

**Supersession by identity, not by field and period.** An `Event` carries an `identity` that says when two lines are the same line:

| Event kind | Identity |
|---|---|
| Meter period | meter reference + period |
| Invoice or delivery line | document reference (invoice or delivery-note number) + line |
| Import item | customs reference (MRN) + item number |
| Spreadsheet row | the saved column mapping's key columns (4B.5), or the row's own place when it has none |
| Otherwise | the document and the line index |

The supersession rules:
- **Same identity:** a new event supersedes the old one. Its measurements supersede that event's measurements, field by field, and its facts supersede that event's facts, name by name.
- **Different identity:** never supersedes, even on the same day. That fixes the same-day collision and cases 06 and 07 (4C.4).
- **A true correction** (the same document read again, or a corrected copy) has the same identity, so it still supersedes.
- **Records without an event** (everything written before this) keep today's rule unchanged.

**Withdrawal.** Removing a document withdraws its events, facts and measurements together. Each gets its own `WITHDRAWN` chain entry, as records do today (`src/lib/layer2/document-removal.ts`). Nothing is deleted.

## 2. The audit chain without changing any existing hash

The hash covers a fixed field list in a fixed order (`canonicalise` in `src/lib/layer2/audit-chain.ts`). That list is version 1, and it never changes.

- **New entries carry `v: 2` and a `kind`** (`record`, `event`, `fact`, `party`, `product`, `site`, `alias`). Each version-2 kind has its own fixed field list and order. A record written with an event uses version 2, so it can carry `eventId`.
- **Verification picks the canonical form by the entry's version.** An entry with no `v` is version 1, and is hashed exactly as today.
- **The chain stays one chain per organisation**, in one sequence. New kinds are links in it, not a second chain.
- **The test that must hold:** every chain written before this change verifies byte for byte after it, and a mixed chain (version 1 then version 2 entries) verifies too.

## 3. What existing grants and shares may see: nothing new

- **Grants (`DataAccessGrant`)** cover records by domain, fields and period, as today. A grant **never** shows events, facts, parties, products or sites unless it says so. A new optional grant setting names the new kinds it covers; it is empty by default, and every existing grant is empty. A buyer sees no new kind of data until the supplier grants it.
- **Share links (`SharedExport`)** are frozen snapshots and are not touched. An old share shows exactly what it froze (4G.1 proves it).
- **The API and exports** carry the new kinds only to the owning organisation, until a grant includes them (4G).

## 4. Withdrawing a document with all its parts

See section 1. One action withdraws everything the document produced. Each withdrawal is on the chain, and the active set no longer includes any of it. Parties, products and sites are not withdrawn with a document: they belong to the organisation. Only the events pointing at them become inactive.

## 5. Suppliers and customers stay private to each organisation

- **Owned by one organisation:** every `Party`, `Product`, `Site` and `Alias` has an `ownerEntityId` and row-level security on it, in the same migration (rule 7).
- **No cross-organisation matching:** one organisation never sees, matches against or learns of another's parties. Entity resolution (4E.3) proposes matches only within the owner's own parties. The cross-organisation `EntityLink` flow for operators stays separate and untouched.
- **A shared name is still two rows.** Two organisations that both buy from "Borusan Mannesmann" each have their own party.

## 6. What the Nucleos contract reads: unchanged

Nucleos reads confirmed records and case payloads over the boundary. CBAM is switched off, and this design adds nothing to the contract: `npm run contract:check` and `verify:boundary` stay green, and the golden set is untouched. The goods-line field names on customs declarations and invoices keep working. They become events and measurements for those documents as well, with no change to the names.

## The migration (4C.2)

- **One additive migration:** six tables, one nullable column, indexes on `(entityId, isActive)` and on the identity, and row-level security on every new table. No public grants.
- **Applied before the deploy** (`docs/DEPLOYMENT.md`).
- **The read-only backup login can read the new tables**, and the restore drill covers them.
- **Nothing is backfilled.** Old documents gain events and facts only when a person chooses "Finish organising this document" (4C.7).

### As built (4C.2, 9 December 2026)

The tables match the model above. These details were settled while building them:
- **Every new row carries `isActive` and `auditHash`.** That includes parties, products, sites and aliases, because they are links on the chain (section 2).
- **`documentId` is optional on events and facts**, as on `DataRecord`, so a value typed in without a document can be stored. It is then Declared.
- **A value's links to its source refuse deletion.** That covers its document, its event, and an event's party, product and site. Nothing is deleted anyway: withdrawal is a chain entry.
- **The database checks a fact's value:**
  - it is in the one column its type names, and the others are empty;
  - money carries a three-letter currency code;
  - the confidence score is between 0 and 1.
- **The database checks an event's period and line:** a period never ends before it starts, and a line index is never negative.
- **Event kinds:** meter period, invoice line, delivery line, purchase, import item, spreadsheet row, other.

## What the owner is asked to approve

1. **The six tables and the one new column**, as above.
2. **Supersession by line identity** for anything with an event; today's rule for everything else.
3. **Version-2 audit entries** for the new kinds, with version 1 frozen.
4. **No new kind visible through any grant** until the grant names it.
5. **Parties, products and sites private** to each organisation, with no cross-organisation matching.
6. **Money stored as a typed fact**, never converted.

Once approved, 4C.2 (the tables) starts, and 4B.5–4B.7 build on it.
