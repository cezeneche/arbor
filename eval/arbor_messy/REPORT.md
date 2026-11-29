# Arbor and messy data: pressure test and plan

29 November 2026 · code at `50c5b22` · branch `audit/messy-data-eval` (new files only; no existing code changed)

> **Update, 29 November 2026: steps 1–8 are built** on branch `fix/messy-data-harm`. The report below describes the code *before* them. What changed is in [Steps 1–8: result](#steps-18-result) at the end.

## Scorecard

| | Capability | Score | Main evidence |
|---|---|---|---|
| a | Ingestion coverage | **PARTIAL** | PDF, JPEG, PNG only: `src/lib/upload/sniff.ts:21-26`. 5 of 5 spreadsheet, CSV, email and text inputs refused |
| b | Canonical data model | **MISSING** | `DataRecord.value Float`, no supplier, product, site, code or line: `prisma/schema.prisma:535-567` |
| c | Extraction accuracy | **PARTIAL** | Values returned are right (99% precision) but only 46% of what was on the page; 10% reaches structure |
| d | Normalisation | **MISSING** | `01/03/2026` read as 3 January; `12 480` as 12; MWh refused; customs `12200.000` kg read as 12,200,000 |
| e | Entity resolution | **MISSING** for documents | Compares registered accounts only: `src/app/api/cron/resolve-entities/route.ts:23` |
| f | Validation rules | **PARTIAL** | Compulsory fields work; no ranges; 8 of 11 cross-checks name a field nothing stores |
| g | Confidence and review queue | **PARTIAL** | 154 of 157 ordinary fields scored exactly 0.80; low confidence does not stop auto-save: `review-policy.ts:29` |
| h | Provenance | **PARTIAL** | Source text on 146/146 ordinary values (143 of 147 checked were verbatim on the page); 37 of 63 CBAM values had none; no page or cell stored |
| i | Re-processing, idempotency | **PARTIAL** | Re-upload is stopped by overlapping period, not by file identity; no content hash on `Document` |
| j | Errors and logging | **PARTIAL** | Running out of model credit marked 4 documents REJECTED as if they were bad |
| k | Security and privacy | **PARTIAL** (code read, not penetration-tested) | Ownership checks and row-level security enforced; no defence against instructions inside documents |
| l | Tests and evaluation in CI | **PARTIAL** | 2,755 unit tests; accuracy set is empty and not in CI: `eval/golden-set.json` |
| m | LLM engineering | **PARTIAL** | Versioned and shape-checked; no structured output, no `stop_reason` check, no fallback |
| n | Hand-off to Nucleos | **PARTIAL** | Typed and drift-checked in CI; meaning is not checked |

No capability earned ACHIEVED on this test.

**Headline numbers** (23 good documents and 6 bad ones actually read or refused):

- End to end with nobody involved, quantities and dates right: **0 of 23**
- Right after one unedited Save: **1 of 23**
- Quantities stored with the right value: **8 of 41**. With the right value and date: **2 of 41**
- Good documents auto-saved, each alone in an empty store: **5, all 5 under a wrong date**
- Cost **$0.078** per ordinary document, **$0.017** per CBAM document; median time **15.1 s**

## Read this first

1. **The model account ran out of credit during this run**, at case 30. The key came from the local `.env`. I cannot tell whether production uses the same account. **If it does, production cannot read documents until it is topped up.** Cases 30–34 were not read and are left out of every score.
2. **A UK customs mass can be read 1,000 times too large, above the review threshold.** The text `Net mass (kg): 12200.000` goes through the real Nucleos endpoint as 12,200,000 kg at confidence 0.88, with no flag about it. Three decimals is how I wrote these test declarations; check how your real ones print it.
3. **The public CBAM page's example prints `24500.000`**, the same format.

## 1. Intent: what Arbor claims

1. Companies submit documents they already have, and Arbor extracts structured data (PRD §3; README).
2. The stated problem is data spread across "accounting software, spreadsheets, email attachments, paper records" (`docs/PRD.md:47`).
3. Accepts "PDF, image, CSV, XML, spreadsheet" (`docs/PRD.md:384`).
4. Identifies the document type itself; the user never categorises (`docs/PRD.md:195`, `:546`).
5. Flags anything below 0.85 before any record is written; nothing is stored until reviewed (`docs/PRD.md:390`, `:393`).
6. Rejects unrecognised types with a reason, never partly processed (`docs/PRD.md:391`).
7. Checks entity match, units, completeness, duplicates and cross-document agreement (`docs/PRD.md:328-340`).
8. Normalises every number to SI and keeps the original (PRD §10).
9. Keeps the exact source text for every value, in a tamper-evident chain (PRD §20).
10. From a customs declaration, produces the UK and EU CBAM outputs through Nucleos (PRD §26).

History: commits from February 2026 are the Nucleos CBAM invoice extractor; Arbor's own ingestion arrives in June; document text moved to Arbor in August ("Phase 2"). There are no GitHub issues to read. Claims 3, 4, 5 and 6 are false in the running code; 7 and 8 are partly false.

## 2. The actual pipeline

```
 upload / email (PDF, JPEG, PNG)           API push (already structured)
        |  user picks the type                     |
        v                                          |
 [1 gate] sniff.ts:21  --other files--> refused    |
        v                                          |
 [2 queue] register.ts:51 -> Inngest               |
        v                                          |
 [3 pre-checks] engine.ts:57 language, :89 image quality
        |
        +-- customs / supplier invoice / CBAM decl. ------------+
        |                                                       v
        |                                  [4b] transcribe  document-text.ts:113
        |                                                       v   text
        |                                  [5b] Nucleos  cbam_extraction.py:98
        |                                       regex -> Haiku gap-fill -> arbiter -> repair
        v                                                       v
 [4a] 3 x Sonnet 4.6  engine.ts:121                [6b] rows  field-mapper.ts:115
        v                                                       |
 [5a] shape check response-schema.ts:68  (drops arrays)         |
        v                                                       |
 [6a] agreement -> confidence  fusion.ts:66                     |
        v                                                       |
 [7] admissibility.ts:55                                        |
        v                                                       v
 [8a] AUTO-SAVE auto-accept.ts:23      [8b] person: ExtractionReview -> confirm/route.ts:24
        |                                                       |
        +----------> [9] record-writer.ts:56 <------------------+
                     SI units, audit chain                      |
                          v                                     v
              Records, queries, exports        case-payload.ts:141 -> Nucleos case -> return
```

| Stage | Status |
|---|---|
| Upload gate, queue, records, audit chain | Real |
| Image-quality gate | Real; refused the unreadable photo |
| OCR vendors (Textract, Document AI) | **Stubs that throw**: `document-text.ts:143-156`. Only model transcription works |
| Ordinary extraction | Real |
| Agreement scoring | Real, in the Python brain; falls back to one sample if it is down |
| Nucleos extraction | Real. Its golden set is 3 invoice and 6 parser texts, all synthetic, no scans |
| Nucleos Excel/CSV parser | **Built, unreachable**: `cbam_spreadsheet_parser.py`; Arbor refuses the files before it |
| Email body text | **Not used** for data on the upload address; only attachments are read |
| Type re-classification | **Missing**: the code says "let the reviewer reclassify" (`process-inbound-email.ts`), no route does it |
| `documentTypeConfirmed` | Computed, **never compared** with the user's choice |
| HMRC / ERP integrations | Mappers exist; not exercised here, and no live credentials were used |

## 3. The messy test set

34 inputs in `inputs/`, written by `generate.py`; expected answers written by hand in `expected/cases.json`. 24 should be stored and 10 should be refused or flagged: 23 PDFs digital, 2 image-only scans, 4 photos, 3 spreadsheets/CSV, 2 emails/texts.

They cover European decimals, `12 480.500`, mixed t/kg/lbs, UK dates, totals rows, merged cells, duplicates, typos, handwriting, four spellings of one supplier, a 40-item declaration, a negative reading, another company's bill, and text that tries to instruct the reader.

**Limits.** All companies are invented. The photos are rendered and distorted, so they are *easier* than real ones. Nobody but me checked the expected answers. 34 documents show which faults exist; they do not give a precise accuracy figure.

## 4. Results

```
eval/arbor_messy/run.sh                                                  # live run, $1.27
python3 eval/arbor_messy/score.py                                        # scores
npx jest --config eval/arbor_messy/jest.config.ts probes                 # no AI
npx jest --config eval/arbor_messy/jest.config.ts replay                 # recorded readings, no AI
nucleos/.venv/bin/python eval/arbor_messy/nucleos_text.py                # Nucleos, perfect text, no AI
```

Real: file gate, the Inngest handler, every model call, Nucleos, the brain, admissibility, auto-accept, the record writer. Stood in: Postgres (in memory), storage, notifications. Not exercised: Inngest retries, HTTP routes, sign-in, the screens. "Unedited Save" repeats the review screen's and confirm route's logic using their own functions.

### Field level (23 good documents)

*Read* = the right value is somewhere in the extraction, judged generously. *Stored* = it reached a record, or a CBAM case, after auto-save or one unedited Save.

| Field | On page | Returned | Precision | Recall (read) | Recall (stored) |
|---|---|---|---|---|---|
| Supplier | 22 | 18 | 100% | 82% | 0% |
| Product | 35 | 9 | 100% | 26% | 0% |
| CN code | 16 | 6 | 83% | 31% | 12% |
| Quantity | 41 | 13 | 100% | 32% | 20% |
| Unit | 41 | 13 | 100% | 32% | 20% |
| Date / period | 19 | 13 | 100% | 68% | 5% |
| Origin | 11 | 8 | 100% | 73% | 9% |
| Emissions | 6 | 0 | n/a | 0% | 0% |
| Document reference | 19 | 18 | 100% | 95% | 5% |
| **All** | **210** | **98** | **99%** | **46%** | **10%** |

The one wrong value: CN code `004417`, taken from invoice number `RW-2026-004417` (case 01).

### Where the 41 quantities went

| Lost because | Count |
|---|---|
| File type refused (spreadsheet, CSV, email, text) | 12 |
| Line items thrown away after being read | 9 |
| CBAM route did not read them | 7 |
| Unit not recognised (MWh, pcs, MJ/m3), which blocks the whole Save | 4 |
| Invoice date rejected, so Save refused | 1 |
| **Stored with the right value** | **8** |
| of which also under the right date | 2 |

**The model is not the main problem.** Most losses happen in code before or after it.

### Faults found

| # | Fault | Evidence |
|---|---|---|
| F1 | UK dates misread. `01/03/2026` → 3 Jan; `31/03/2026` unreadable, so the period becomes 3 Jan to today. No date → the last 365 days | `review-policy.ts:149` (`Date.parse`), `:239`; `probes.txt`; live cases 06, 09, 12, 25 |
| F2 | Customs mass 1,000× too large at confidence 0.88, unflagged. The parser *knows* it is ambiguous and the caller drops that | `_validators.py:24` returns `(value, ambiguous)`; `cbam_customs_labels.py:162` keeps `[0]`. 40-item declaration, perfect text, no model: **0 of 40** masses right |
| F3 | Line items always lost. The prompt asks for an array; the checker accepts only text and drops the field | `prompts.ts:22` vs `response-schema.ts:13`; 3 of 3 documents: "(1 unreadable field(s) discarded)" |
| F4 | Low-confidence figures are saved with nobody looking. Only *critical* flags stop auto-save; low confidence and wrong company are warnings | `admissibility.ts:115`, `:303`, `review-policy.ts:29`. Replay: 43,250 kWh at 0.30, flagged → ACCEPTED |
| F5 | The model's own warnings are discarded. It wrote that −48,250 kWh was "physically implausible… All flagged accordingly"; fusion replaced the flags with "did the samples agree" | `fusion.ts:94-104`; case 27 |
| F6 | Wrong things become **Verified** on one Save: the negative reading, the other company's bill, and the estimated read (the code looks for the exact word `ESTIMATED`; the model returned a sentence) | `admissibility.ts:122`; `replay.txt` 17, 27, 29 |
| F7 | One goods line read suppresses the rest. The merge is written to handle this and its caller skips it | `_extractor.py:488` vs its docstring at `:278`; cases 01, 15, 24 (a line with a code and no mass blocked the model's lines) |
| F8 | Nucleos throws away correct values because it looks for them literally: `2026-03-12` is "not in" `12 March 2026`, and 1850 is "not in" `1,850` | `_extractor.py:143`, `:336`; dates in 01, 02, 15, 24; masses in 02 and 05 |
| F9 | Only the first 6,000 characters reach the gap-filler, unflagged. The 40-item declaration is 7,378 | `_extractor.py:256` |
| F10 | Two sites' bills for a month look like duplicates; "replace" would retire the other site's record. Two fuel receipts on one day collide the same way | `duplicate-check.ts:47`; case 07 |
| F11 | Numbers: `12 480`→12, `24.500,00`→24.5, `£1,200.50` and `(500)`→unreadable. 11 of 15 formats wrong | `parse-numeric.ts:13`; `probes.txt` |
| F12 | Units: 24 of 45 spellings refused, including MWh, KGM, TNE, tons, pcs, ha, kg CO2e. One refused unit blocks the whole document | `canonical-measurement.ts:11-37`; `confirm-validation.ts:79` |
| F13 | 8 of 11 cross-document checks cannot fire | `cross-validation.ts:87-183`; `probes.txt` |
| F14 | No credit, or any API failure, marks a document REJECTED and hides the reason: `Promise.allSettled` swallows it, so Inngest never retries | `engine.ts:128-146`; live cases 30–33 |
| F15 | Emailed spreadsheets vanish with no notice; emailed PDFs become OTHER and can auto-save a field at 0.20 | `inbound-attachments.ts:39`; `replay.txt` |
| F16 | CBAM values without evidence default to confidence 1.0 | `field-mapper.ts:199` |
| F17 | Uploads allow 50 MB; the model API accepts 32 MB per request and base64 adds a third. *Not tested* | `constants.ts:82` |
| F18 | A long answer cut at the token limit is not detected; `stop_reason` is never read. *Not triggered in this run* | `engine.ts:205`, `document-text.ts:119` |

### Bad inputs

Judged each alone in an empty store. In the shared run several looked "caught" only because case 06 had been filed over eleven months by F1, so every later bill overlapped it.

| Input | Outcome |
|---|---|
| 16 unreadable photo | **Caught** (refused for quality) |
| 26 empty invoice | **Caught** (cannot be saved) |
| 27 negative consumption | **Half**: the brain's check sent it to review, but the record was already written and stays active; one Save makes it Verified |
| 28 six-digit code, net above gross | **Half**: code flagged; net above gross not noticed |
| 33 exact duplicate (replayed) | **Caught**, by overlapping period |
| 31 reversed period (replayed) | **Caught**: the writer refuses it, as an error rather than a message |
| 17 estimated read | **Silently accepted** |
| 29 another company's bill | **Silently accepted** |
| 30 wrong document type; 32 injected instructions | **Not tested** (no credit) |

Of 8 tested: 4 caught, 2 half-caught, 2 silently accepted.

### Cost, time, repeatability

- 107 calls, 87 succeeded. Ordinary route $0.078 and 16.5 s each (14 documents); CBAM $0.017 and 9.4 s each (8).
- Prompt caching is switched on but did nothing: 0 tokens read from cache.
- Two documents read twice (06, 24) gave identical values. Three samples agreed on 154 of 157 ordinary fields, so tripling the cost bought almost no information, and the score it produces is always 0.80.

## 5. Capability evidence

**a. Ingestion: PARTIAL.** PDF, scan and photo all read, including handwriting and a dark skewed photo. Excel, CSV, XML, email text, Word, TIFF and iPhone HEIC are refused (`probes.txt`). API push exists (`src/app/api/v1/ingest/route.ts`).

**b. Canonical model: MISSING.** Each record is one number with a field name and a period. The CBAM case is the only structure with goods lines. 9 document types have no field that can be stored.

**c. Accuracy: PARTIAL.** Step 4.

**d. Normalisation: MISSING.** Countries are normalised only on the CBAM route; currency is not handled; CN codes are length-checked, not looked up. F1, F2, F11, F12.

**e. Entity resolution: MISSING** for this purpose. A sound name scorer exists (`brain/app/resolution.py`, `blocking.ts`) but is given accounts, not the supplier names in documents. Four spellings of Borusan stayed four strings.

**f. Validation: PARTIAL.** Compulsory and conditional fields, expiry, six-digit codes and non-negativity work. No plausible ranges (10^30 kWh passes confirm), no net ≤ gross, no totals check.

**g. Review: PARTIAL.** A queue and screen exist. 144 of 157 ordinary fields sat below 0.85 and unflagged; on CBAM the opposite, 71 of 85 flagged, because one document-level flag is copied to every field. Both make flags useless to a reviewer.

**h. Provenance: PARTIAL.** Source text is good on the ordinary route. Nucleos returns page and position; `ExtractedField` has nowhere to put them (`schema.prisma:509-525`).

**i. Idempotency: PARTIAL.** API batches are keyed (`ingest-operation.ts`); emails are claimed once; CBAM case creation is keyed. Uploaded files are not hashed, and there is no way to re-read a document with a better extractor.

**j. Errors: PARTIAL.** Request IDs, Sentry and stalled-document recovery are in place. F14 and F15 fail quietly.

**k. Security: PARTIAL.** Ownership is checked on document routes (`confirm/route.ts:49`), row-level security is enforced in CI, secrets stay server-side. I did not attack it. Documents are sent whole to a US processor.

**l. Tests: PARTIAL.** The evaluation runner exists and passes trivially: zero cases, and no CI step calls it.

**m. LLM: PARTIAL.** Good: extractor version stamped, timeouts, shape check, agreement sampling. Missing: structured output, `stop_reason`, fallback, spend limit or alert.

**n. Hand-off: PARTIAL.** Schemas generate both sides, with a drift check and a live boundary test in CI. But the contract accepts any 6–8 digits as a code and any positive number as a mass.

**Could not verify:** production data volumes or real documents; whether production shares the key; Inngest retry behaviour; cases 30, 32 and 34 live; whether the live model would have corrected F2 (the code says a deterministic value is never overridden, `_extractor.py:8`).

## 6. Verdict

**Partly, and not yet for the goal as stated.** Arbor can read a clean, known, single-figure document, and once a figure is right it protects it well: source text, immutability and the audit chain are real. But the goal was messy data in, reliable structure out. Of 41 quantities on 23 realistic documents, 8 were stored and 2 were stored under the right date; no document got through correctly without a person. The cause is encouraging: the model read what it was allowed to keep almost perfectly, and most of the loss is in parsing, schema and gating code that can be fixed and tested without any AI.

**Three biggest risks if a real SME uploaded tomorrow**

1. **Wrong facts that look certified.** UK-dated bills filed under the wrong months, another company's bill accepted, a negative reading one click from Verified.
2. **A CBAM return wrong by 1,000×.** It arrives above the confidence threshold and carries real money from January 2027.
3. **Quiet loss.** Spreadsheets refused, emailed ones dropped, line items discarded, documents rejected when the account is empty. The customer believes Arbor has their data.

---

# Phase 2: how it should be done

Plan only. Nothing here has been built.

## 7. Target design

### Architecture

```
any file / email / API
   v
[A] INTAKE        hash, store, unpack (zip, email), one Document per file
   v
[B] LAYOUT        PDF text layer | OCR | spreadsheet cells | email text
                  -> tokens with a location (page+box, or sheet+cell, or offset)
   v
[C] CLASSIFY      type + how many documents inside; ask one question if unsure
   v
[D] EXTRACT       schema-validated output; every value cites token ids
   v
[E] NORMALISE     pure, tested code: number, unit, date, country, code, currency
   v
[F] RESOLVE       supplier, product, site -> ids, or a proposed match
   v
[G] VALIDATE      field, row, document and cross-document rules
   v
[H] DECIDE        auto-save | ask about specific fields | refuse with a reason
   v
[I] WRITE         Layer 2, unchanged in spirit: SI, audit chain, supersession
   v
Records · CBAM hand-off built from the same canonical rows
```

A–H are Layer 1 (AI only in C and D); I is Layer 2. This keeps the CLAUDE.md layer rules, and puts every deterministic step where it can be unit-tested.

| Choice | Recommend | Considered | Why |
|---|---|---|---|
| Text and position | PDF text layer first; OCR service for scans; model vision for what OCR scores poorly | Model transcription only (today) | Provenance needs coordinates, and code can check a value against real tokens. Cost: a vendor and a data-processing agreement |
| Spreadsheets | Parse cells in code; model maps columns once per layout; mapping saved per supplier | Convert to PDF and read | Every cell stays exact and addressable; the 1,000th row costs nothing |
| Extraction | Model with structured output, one schema per type | Regex first (Nucleos today); free JSON (Arbor today) | Regex cannot cover layouts; free JSON caused F3 |
| Model | Measure `claude-opus-5-5`, `claude-sonnet-5-5` and `claude-haiku-5-5` on the test set; take the cheapest that meets step 9 | Stay on Sonnet 4.6 | Prices per million in/out: $4/$20, $2/$10, $0.10/$0.50, against $3/$15 today. Unmeasured, so no pick yet |
| Samples | One; a second independent reader only on quantity, unit, code and date | Three of the same (today) | 154 of 157 agreed; same-model samples share mistakes |
| Queue | Keep Inngest | Move to another queue | Works; the faults are elsewhere |
| CBAM | Nucleos keeps scope, method, relief and returns; it receives canonical rows | Two extractors (today) | Two vocabularies never meet. This changes the Nucleos boundary, so it needs your explicit agreement |

### Canonical schema

```ts
type SourceRef = { documentId: string; text: string } & (
  | { kind: 'page'; page: number; box: [number, number, number, number] }
  | { kind: 'cell'; sheet: string; cell: string }      // "Deliveries Q1", "E7"
  | { kind: 'span'; start: number; end: number })      // email or text

type Cited<T> = { value: T; raw: string; source: SourceRef[]; confidence: number;
                  origin: 'read' | 'corrected' | 'entered' | 'default' }

interface SourceDocument {
  id: string; sha256: string                           // required; unique per organisation
  type: DocumentType; typeConfidence: number           // required
  reference?: Cited<string>; issueDate?: Cited<IsoDate>; language: string
  extractorVersion: string                             // required
}

interface Event {                                      // one delivery line, meter period, purchase
  id: string; documentId: string; lineIndex: number    // required
  kind: 'purchase'|'delivery'|'import'|'energy'|'fuel'|'production'|'freight'|'waste'|'water'|'emissions'|'certificate'
  period: { start: IsoDate; end: IsoDate }             // required; never guessed
  partyId?: string; productId?: string; siteId?: string
  meterRef?: Cited<string>; readType?: 'actual'|'estimated'|'unknown'
  originCountry?: Cited<Iso2>; cnCode?: Cited<Cn8>     // cnCode required for 'import'
  customsRef?: Cited<string>; installationId?: string  // customsRef required for 'import'
}

interface Measurement {                                // becomes a DataRecord
  eventId: string                                      // required
  quantity: 'mass_net'|'mass_gross'|'energy'|'volume'|'count'|'money'|'area'|'distance'
          | 'emissions_direct'|'emissions_indirect'|'intensity_direct'|'intensity_indirect'
  value: Cited<Decimal>; unitRaw: string               // required, as printed
  siValue: Decimal; siUnit: 'kg'|'MJ'|'m3'|'m2'|'km'|'kg_co2e'|'count'|'kg_co2e/kg'|Currency
  ambiguous: false                                     // an ambiguous reading cannot be stored
}

interface Attribute { eventId: string; name: string; value: Cited<string> }   // text facts

interface Party   { id: string; legalName: string; country?: Iso2; regNo?: string; eori?: string; aliases: Alias[] }
interface Product { id: string; name: string; cnCode?: Cn8; aliases: Alias[] }
interface Site    { id: string; name: string; meterRefs: string[] }
interface Alias   { text: string; status: 'proposed'|'confirmed'|'rejected'; by?: string }
```

In Postgres these are added beside `DataRecord`, which gains a nullable `eventId`. Existing records, hashes and the audit chain are untouched. New tables get row-level security in the same migration.

### Extraction, confidence and review

- **Rules** read what is machine-written: XML, CSV, customs data files, spreadsheet cells.
- **The model** reads the rest. It returns printed text plus token ids, never a converted number; step E converts. A value whose tokens do not contain it is dropped *and* reported.
- **Confidence** is earned from checks, not self-report: OCR score of the cited tokens, second reader agrees, number parsed one way only, line totals add up, code exists, supplier known. A small table maps those to a probability, fitted on reviewer corrections (the calibration code already exists).
- **Auto-save** only when every stored field is at or above 0.85, nothing is ambiguous, the company matches, and no rule failed. This is the PRD's rule; whether *anything* may be auto-saved before review is a decision for you, because PRD line 393 says no.
- **Review** asks about fields, not documents: "Is this 12,200 kg or 12,200,000 kg?" beside the highlighted page.
- **Instructions inside documents**: text is passed as data, no tools are available, and token citation means an invented value cannot pass.

### Provenance, resolution and validation

- **Provenance**: `SourceRef` on every value, shown as a highlight; kept in the audit payload.
- **Resolution**: exact identifier (EORI, VAT, registration) → confirmed alias → name score (the existing brain scorer) → person. Never merges by itself. Aliases belong to one organisation.
- **Validation**: rules as data, each with a message and severity. Field (range by quantity and sector), row (net ≤ gross; quantity × price ≈ amount), document (lines = total; period valid; present − previous = consumption), across documents (order, delivery, invoice and customs for the same goods, joined on event and product rather than field name).

## 8. Implementation plan

Ordered by effect on real accuracy. S under a day, M 2–4 days, L 1–2 weeks. Each step starts with a failing test from this set.

### Stop the harm

| # | Step | Files | Accepted when | Size |
|---|---|---|---|---|
| 0 | Check and top up model credit; add a spend alert | none (you) | Production reads a document | S |
| 1 | Customs mass: keep `ambiguous`; use kg three-decimals on customs; flag otherwise. *Nucleos rule 5: needs your approval* | `cbam_customs_labels.py`, `cbam_customs_parser.py`, `_regex.py`, golden set | `12200.000` → 12,200; 34 gives 40 of 40; no ambiguous mass unflagged | S |
| 2 | One date parser, day first for UK; unreadable or missing → ask, never 365 days | new `lib/normalise/date.ts`, `review-policy.ts`, `case-payload.ts` | All 10 date probes pass | S |
| 3 | Auto-save gate: low confidence, flags, wrong company and missing date all stop it; write nothing before the constraint check | `review-policy.ts`, `admissibility.ts`, `extract-document.ts`, `auto-accept.ts` | 17, 27, 29 and the 0.30 case write no record | S |
| 4 | Keep line items; normalise read type and other fixed choices; keep the model's warnings | `response-schema.ts`, `prompts.ts`, `fusion.ts`, `admissibility.ts` | 03, 10, 14 keep 9 of 9 lines; 17 is never Verified; 27 stays flagged | S |
| 5 | Provider failure is not a bad document: retry, then "could not be read yet" and an alert; read `stop_reason` | `engine.ts`, `document-text.ts`, `extract-document.ts` | Simulated 400/429/cut-off never gives REJECTED | S |
| 6 | Numbers and units: both decimal styles, spaces, currency, brackets; MWh, KGM, TNE, pcs…; one bad unit no longer blocks the rest | `parse-numeric.ts`, `unit-conversion.ts`, `canonical-measurement.ts` | All number probes right or reported ambiguous; units ≥ 40 of 45 | M |
| 7 | Nucleos: fix the merge guard, the literal-evidence check and the 6,000 cut; no default 1.0 | `_extractor.py`, `_validators.py`, `field-mapper.ts` | 01, 02, 15, 24 quantities right, or asked about | M |
| 8 | Correct the pricing sentence and the CBAM example's number format | marketing pages | Site matches product | S |

### Make it measurable

| # | Step | Files | Accepted when | Size |
|---|---|---|---|---|
| 9 | This set in CI: recorded readings on every pull request, live run weekly with a spend cap | `eval/arbor_messy`, `.github/workflows` | A step-2 regression fails a pull request | M |
| 10 | 100 real, consented documents, two people labelling each | `eval/` (private store) | Agreement between labellers ≥ 98% | M + your time |

### Organise the mess

| # | Step | Files | Accepted when | Size |
|---|---|---|---|---|
| 11 | File hash, re-read with a newer extractor, duplicate by content | `schema.prisma`, `register.ts` | 33 refused with "already uploaded" | S |
| 12 | Document type detection, changeable by the reviewer | `engine.ts`, upload screens, new route | ≥ 95% right on the set; 30 refused | M |
| 13 | Canonical tables: Event, Measurement, Attribute, Party, Product, Site | `schema.prisma`, `record-writer.ts` | 06 and 07 coexist; audit chain verifies before and after | L |
| 14 | Structured-output extraction per type into those tables | `lib/extraction/*` | Recall (read) ≥ 90% on PDFs and photos | L |
| 15 | Spreadsheet and CSV intake, with saved column mappings | new `lib/intake/sheet/*` | 19, 20, 21: all 9 rows, no totals rows, duplicate row once | L |
| 16 | Email and text intake; tell the sender what was not accepted | `process-inbound-email.ts` | 22 and 23 read; nothing dropped silently | M |
| 17 | Page, box and cell provenance, highlighted in review | layout step, review screen | 100% of stored values | L |
| 18 | Supplier, product and site resolution with a review list | `entity-resolution/*`, brain scorer | Borusan spellings propose one supplier; no false merge | M |
| 19 | Rules engine; rebuild the cross-checks on events | `validation/*` | 28's net above gross caught; 0 dead rules | M |
| 20 | Nucleos receives canonical rows; contract carries units and code checks | `contract/`, `case-payload.ts`, Nucleos | Golden set unchanged; `004417` cannot pass | L |
| 21 | Folder upload: sort, de-duplicate, group, show what is missing | upload, documents screens | 34 mixed files in one drop, no manual typing | L |

Steps 0–8 are about two weeks of work and need no new vendor. My estimate, not a measurement.

## 9. Definition of done

On this set plus the 100 real documents, held out from prompt tuning:

| Measure | Now | Target |
|---|---|---|
| Precision: quantity, unit, date, CN code (stored values) | dates 5% stored right; one false code in six | ≥ 99% |
| Recall (read): quantity and unit | 32% | ≥ 95% |
| Recall (stored, right value and date): quantity | 5% (2 of 41) | ≥ 90% |
| Supplier, product, origin, reference (stored) | 0–9% | ≥ 95% |
| Emissions (stored) | 0 of 6 | ≥ 95% |
| Bad inputs caught | 4 of 8, 2 half | 100%; none saved without a person |
| Values off by 10× or more and unflagged | at least one path | **0**; any is a release blocker |
| Auto-saved with a wrong value or date | 5 of 5 good auto-saves | 0 in the last 200 |
| Good documents needing no person | 0 of 23 | ≥ 60%, at the precision above |
| Values with page/cell provenance | 0% | 100% |
| Same input twice | 2 of 2 same | 100% same; no duplicates |
| Duplicate and alias merges that were wrong | not measured | 0 |
| Flags that were real problems | not measured | ≥ 50% |
| Cost and time per document | $0.078 / $0.017; 15 s | ≤ $0.05; ≤ 20 s median |

**Decisions needed before coding:** (1) go-ahead for steps 0–8; (2) approval to change Nucleos parsing in steps 1 and 7; (3) whether anything may be saved before a person looks; (4) an OCR vendor and its data terms, by step 17; (5) who supplies and labels the 100 documents.

---

# Steps 1–8: result

Built 29 November 2026 on `fix/messy-data-harm`. The ordinary documents' recorded readings were replayed through the new code (`results/replay.txt`); customs and invoice readings are made inside Nucleos and need a live run, which needs model credit.

| Measure | Before | After (replay) |
|---|---|---|
| Right after one unedited Save | 1 of 23 | **10 of 23** |
| Quantities stored with the right value and date | 2 of 41 | **12 of 41** |
| Dates stored right | 5% | **53%** |
| Saved to the records database with nobody looking | 5 good, 2 bad | **0** |
| Estimated read, or another company's bill, Verified on one Save | yes | **no, Declared** |
| Negative consumption | Verified on one Save | **cannot be saved** |
| Number, unit and date formats wrong (three expectations corrected since: ½, "approx 500" and 1.234) | 39 of 70 | **5, all asked about on purpose** (ton, tons, gallons, tCO2, blank) |
| 40-item declaration, weights right, no model | 0 of 40 | **40 of 40** |

The baseline column counts documents in one shared store, the replay each alone; the date column is the fairest comparison.

| Step | Done | Left |
|---|---|---|
| 1 Customs weight | A number settles itself, or the document settles it, or it is flagged at 0.5 and a person is asked. A following word is no longer taken as the unit | Check against real declarations |
| 2 Dates | One reader, day first; no date means the reviewer is asked | |
| 3 Save gate | Auto-save is **removed**: nothing enters the records database before a person checks it. "Confirm everything" skips anything in doubt. The review screen now shows the words each value was read from | Documents auto-saved before this keep their old dates until someone confirms them |
| 4 Readings kept | Lists, numbers, the model's own doubts; only an actual read, the right company and a non-negative quantity can be Verified | Line items are kept on the reading; step 13 makes them records |
| 5 Failure | A service failure is retried and never REJECTED; a cut-off answer is not an answer | |
| 6 Numbers, units | Done; an unknown unit is asked for and no longer blocks the document | |
| 7 Nucleos merge | One line no longer hides the rest; values are checked in the form the page prints; the whole text is sent; no evidence is 0.5, not 1.0 | Live run. Emissions given per tonne are still not read (step 14) |
| 8 Public copy | Pricing sentence, CBAM example and "stored straight away" corrected | |

Also found and fixed on the way: an empty flag list was replaced by a new one, so everything the line merge reported was lost; on customs documents the generic reader's flags were dropped; "12 bundles" could become 12 kg.

Nucleos's frozen golden set passes **unchanged**. Gates: Arbor 2,895 tests; Nucleos 1,399 with Postgres and no skips; brain 104; boundary 38 of 38; contract, lint, types, format and build clean.

**Decided 29 November 2026 (owner took the recommendation):** nothing enters the records database until a person has confirmed it, as PRD section 13 says. Automatic saving is looked at again after step 14, when confidence is rebuilt and real documents show how often it is right.

## Reading without AI (29 November 2026)

Owner's decision: no paid AI for now, and every Claude path kept for when AI goes
live. `AI_CALLS` is the one switch, off unless it is exactly `on`, in Arbor
(`src/lib/ai/switch.ts`) and Nucleos (`AppConfig`). Off, no key is needed and no
client can be made. On, the pipeline is the one measured above.

With it off: digital PDFs are read from their own text (`unpdf`, MIT) by the
labels they print; customs text goes to Nucleos's parser, and invoices to a
reader that runs only while AI is off (`cbam_invoice_parser.py`: tables, English,
German, French, Turkish). A photo or a scan has no text: its fields come back
empty (a customs or invoice one is refused in plain words). A value no label
gives is left empty.

Whole pipeline, real Nucleos, no model call, $0, `run.sh --no-ai`, on the 29
cases the model read:

| | With the model | No AI, first run | Labels tuned | Invoices added |
|---|---|---|---|---|
| Expected values read right, of 210 | 98 (46%) | 73 (35%) | 87 (41%) | 117 (56%) |
| Returned values that were right | 99% | 100% | 100% | 100% |
| Quantities read, of 41 | 13 | 17 | 18 | 23 |
| Right after one unedited Save, of 23 | 10 | 6 | 8 | 11 |
| Cost per document | about $0.05 | $0 | $0 | $0 |

The model column is the recorded run replayed through steps 1 to 8. Customs and
invoice readings in it were made by the older Nucleos and not read again, so it
understates the model on those: this does not show that rules read invoices
better than the model does. The last two columns were tuned on these files.

With the 40-item declaration the model never read: 40 of 40 weights and codes
right, 12 of 24 after one Save.

Documents not tuned to (`holdout/`, six, scored before any change): **51 of 60
fields right, 1 wrong.** The wrong one and some vocabulary were then fixed, so 56
of 60 is not a fresh score. Five fresh invoices: every code and mass right, three
header fields missed, one packing row taken as goods; then fixed, and kept as
tests. One author wrote the rules and these; real documents will do worse.

Still worse without the model: photos and scans, documents written as sentences,
layouts with unusual labels. Supplier names come from the letterhead and are
always asked about.

Trust: a figure the document gave nothing for, typed in by a person, is now
Declared. Before, typing in a whole scan saved it Verified.

The query box reads a question by the words it knows, lists the words it did not
use, reports a supplier it does not know, and refuses what it mostly does not
follow. Nothing replaces reading request emails or writing the narrative yet.
