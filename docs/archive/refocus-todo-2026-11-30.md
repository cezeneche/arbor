# Arbor refocus: the complete to-do

Created 30 November 2026, from the combined report of the same day. Code read at `e36c2b0`. Nothing below is built yet.

**Goal.** An SME brings a folder of its own files and leaves with a complete, understandable dataset, without needing to understand Arbor or CBAM.

> Bring your files → check the exceptions → find, download or share organised data.

Sizes are estimates: **S** under a day, **M** 2–4 days, **L** 1–2 weeks.

---

## Rules for every item

1. One branch and one pull request per item. Never commit to `main`. Merge only on the owner's word.
2. State the layer first (CLAUDE.md). Layer 1 writes no records. Layer 2 uses no AI. Layer 3 is read-only and does no calculation.
3. Write the failing test first, then the code.
4. **No paid AI or paid OCR.** `AI_CALLS` stays off. Never delete the Claude key or the Claude code paths. Never run `npm run eval`: it calls the paid model.
5. Nothing becomes a record until a person confirms it. Automatic saving stays removed.
6. Records are never overwritten, and every audit hash written before this work must still verify after it.
7. Every new table gets row-level security in the same migration. Migrations are additive and are applied before the deploy (`docs/DEPLOYMENT.md`).
8. A Nucleos change needs the owner's approval and an **unchanged golden set**. Arbor has been forked for another product, so keep Nucleos and shared-code changes small (`nucleos/CLAUDE.md`, rules 5 and 7).
9. Signed-in screens: design-system values only, weights 300 and 500, no modals, no tabs, one primary action, plain English for suppliers.
10. Done means: `npx tsc --noEmit`, `npx eslint --max-warnings=0 src`, `npm run format:check`, `npx jest --ci`, `npx next build`, `npm run contract:check` and, where touched, `npm run test:python` and `npm run verify:boundary` all pass with no failures and no skips. After a production release, `/api/health/ready` returns 200.
11. Tick an item only when its "Done when" line has been shown, and write the evidence under it.

---

## Owner decisions and actions

Items that depend on one of these say so. "Recommended" is what the plan assumes; nothing irreversible starts without a yes.

- [ ] **O1. Confirm the direction.** Arbor is an SME data product; CBAM is an add-on. *Recommended: yes.*
- [ ] **O2. Approve switching features off** (section 7A), after the usage check in 0.2. *Recommended: yes.*
- [ ] **O3. Approve deletions** (section 8). *Recommended: yes, code only; database tables stay.*
- [ ] **O4. Approve ordinary invoices leaving the CBAM reader** (1.7) and, later, Nucleos receiving Arbor's organised rows (3.14). *Recommended: yes, as two separate approvals.*
- [ ] **O5. Supply 20–30 real documents** from two or three SMEs, with written consent. Include messy ones: photos, spreadsheets, forwarded emails.
- [ ] **O6. Name a second person** to label those documents with you.
- [ ] **O7. Free OCR first, paid AI off.** *Recommended: yes.*
- [ ] **O8. Trust label for spreadsheets.** A spreadsheet a company made itself is not a third-party source. *Recommended: always Declared, until the admissibility spec defines a spreadsheet type.*
- [ ] **O9. Approve the business-record design** (3.1) before any table is created. It is the hardest change to undo.
- [ ] **O10. Email domain.** Choose and own it, and set up inbound email. Needed by 5.7 and 5.9. (Also `docs/marketing/todo.md` D2 and O-F1.)
- [ ] **O11. XML and Word files.** PRD §13 promises XML. *Recommended: change the PRD to "later"; give a clear refusal for both.*
- [ ] **O12. Approve the new menu** (7B) from a clickable preview before it ships.
- [ ] **O13. One real run:** upload a PDF over 4.5 MB on a preview (open since O-F7). Needed by 2.2.

---

## 0. Decide and measure

- [ ] **0.1 Record the new direction** (S, needs O1). Add a scope note to `docs/PRD.md`; mark `docs/MASTER_PLAN.md` as parked ideas, not a list to finish; link this file from `docs/engineering-todo.md`.
  - Done when: a new session reading CLAUDE.md and the PRD reaches this file.
- [ ] **0.2 Check who uses what in production** (S, needs the owner's approval to read). Counts only, no customer content: SSO organisations, webhook subscriptions, connected integrations, API keys, users with the auditor or verifier role, benchmark consents, definition agreements, named stewards, agricultural documents, open shares and grants.
  - Done when: the counts and date are written here. Any feature in real use moves from "switch off" to "keep".
- [ ] **0.3 Put the free test set in CI** (M). `eval/arbor_messy/run.sh --no-ai` costs nothing and calls no model. Use it on every pull request with a floor: 12 of 24 right after one Save, returned values 100% right, none saved with nobody involved.
  - Done when: deliberately breaking UK date reading fails a pull request.
- [ ] **0.4 Build the real-document set** (M, needs O5, O6). Keep it **outside the repository**, because `eval/fixtures/` is committed. Record consent, retention and who may open it. Two people label each document separately. Hold back half; nobody tunes on that half.
  - Done when: the two labellers agree on at least 98% of fields, with every difference settled.
- [ ] **0.5 Measure the starting point on real documents** (S, needs 0.4). Report: values that reach a usable record, corrections per document, minutes per document, documents refused.
  - Done when: the baseline is written here. Every later section re-runs it.
- [ ] **0.6 Agree the targets** (S, needs 0.5). Proposed: no value wrong by 10 times or more without a flag; stored values at least 99% right for quantity, unit and date; at least 90% of quantities reach a record; no repeated file stored twice.
  - Done when: the owner has accepted or changed each number, with the real baseline beside it.

---

## 1. Quick, partly built, immediately useful

### Supplier export

- [ ] **1.1 Make the CSV export safe and complete** (S). Two faults in `src/lib/export/csv-formatter.ts`: text beginning `=`, `+`, `-`, `@`, tab or return is written as it is, so a spreadsheet could run it; a lone carriage return is not quoted. It also leaves out provenance PRD §20.2 requires: source text, submitted time, audit reference, original value and unit. Neutralise **text** cells only: negative numbers must stay numbers. Add new columns **at the end**, so existing imports keep working. Check XML for the same missing provenance.
  - Done when: hostile cells open as plain text, numbers open as numbers, the old columns keep their order, and every PRD §20.2 item is present.
- [ ] **1.2 Let a company download its own records** (M, after 1.1). New read-only route for the signed-in organisation's records. The existing `/api/query/export` is for buyers and reads other companies' shared records: do not loosen it. Formats: spreadsheet-friendly CSV and JSON. Use the same filters as the screen. Verified/Declared/Estimated always present, in plain words. Handle large sets without silently cutting them off.
  - Done when: a supplier and a buyer can each export only their own records; another organisation's ID in the request changes nothing; 10,000 records export in full.

### Manual entry

- [ ] **1.3 Make the manual endpoint safe before giving it a screen** (M). `src/app/api/records/manual/route.ts` today accepts any field name, a domain chosen by the caller and a negative quantity, and **writes beside existing records without asking**, so a typed figure and a Verified one for the same period would both count. Change it: accept only known figures, work out the domain on the server, refuse negative quantities, use the same duplicate question as document review (replace or keep both), and never replace a Verified record without that answer.
  - Done when: each of those cases has a test, and the result is always Declared with method "manual entry". Check API callers of the old shape first.
- [ ] **1.4 "Add a figure" screen** (M, after 1.3). Asks in plain words: what, how much, unit, which dates, which site if known. The user never picks a domain. Says it is Declared and that a document can make it Verified.
  - Done when: an office manager can add a meter reading in under a minute, and uploading the matching bill later replaces it with a Verified record, keeping both in the history.

### "What am I missing?"

- [ ] **1.5 Bring back the gaps view** (M). Reuse `src/lib/layer3/coverage-matrix.ts` and `src/components/overview/CoverageMatrix.tsx`. Fix three things first: it groups by domain, so a gas bill hides a missing electricity bill; the current quarter must not show as missing; the time before a company first kept a kind of record must not show as missing.
  - Done when: a company with March and May bills sees April missing; a new company sees no red; it reads correctly in greyscale and with a screen reader; each gap links to upload or "Add a figure".

### Invoices and CBAM

- [ ] **1.6 Show what happens today** (S). Add an ordinary invoice with no goods weight to the test set. From reading the code, `total_value` cannot be read on the CBAM route and nothing can be saved. Confirm this by running it before changing anything.
  - Done when: a failing test shows it.
- [ ] **1.7 Read ordinary invoices as ordinary documents** (M, after 1.6, needs O4). Only `SUPPLIER_INVOICE` changes; customs and CBAM declarations stay. If the organisation does not use CBAM, use the ordinary reader; if it does, keep today's route until 3.14.
  - **Trap:** nine places ask `isCbamRelevant(documentType)`: reading, review screen, review policy, confirm, tier, handoff and reuse. If they answer from the current setting, switching CBAM on between reading and saving would judge a document by the wrong rules. Store or derive **how the document was actually read** (today's marker is `+nucleos:` in `ExtractionJob.extractorVersion`) and make every step after reading use that one answer.
  - Done when: without CBAM, an invoice saves its total and never mentions EORI; with CBAM, behaviour is unchanged; switching the setting mid-review changes nothing for that document; golden set and `verify:boundary` unchanged.
- [ ] **1.8 Offer "Use this in CBAM" on an ordinary invoice** (M, after 1.7). Turning CBAM on later must not need a second upload.
  - Done when: an already saved invoice opens a case once, pressing twice gives the same case, and its records are not written again.

### Two holes the tests already show

- [ ] **1.9 Another company's bill** (S). It is saved as Declared on one Save today. Ask "This is addressed to X. Is it yours?" and require an answer. Record the answer as its own audit entry, as sign-up does with the terms; do not add fields to the existing record entry, which would change how hashes are built.
  - Done when: case 29 cannot be saved without that answer; a trading name or a group company can be.
- [ ] **1.10 Net weight above gross weight** (S). Flag it and require a person to correct or explain it.
  - Done when: case 28 no longer saves silently.

---

## 2. Spreadsheets and CSV

- [ ] **2.1 Choose the parser** (S). Free, maintained, passes `scripts/ci/audit-gate.mjs`. Check the candidates' advisories on the day; the `xlsx` package on npm has known high-severity ones. Consider parsing CSV in our own code. Measure on files 19, 20 and 21 and the real set.
  - Done when: the choice and reasons are written here.
- [ ] **2.2 Let the files in safely** (M, after 2.1, needs O13). Every place that assumes PDF, JPEG or PNG: `src/lib/upload/sniff.ts`, `ALLOWED_MIME_TYPES` in `src/lib/constants.ts`, the path rule in `src/app/api/documents/upload/finish/route.ts`, `src/lib/storage.ts`, the picker and messages, email attachments, and any file-type limit on the storage bucket.
  - **Trap:** `src/lib/storage-retrieval.ts` treats every unknown type as a JPEG. Fix that first.
  - **Trap:** CSV has no signature. Decide by content, never by name alone. Stored files must download, never display as a web page.
  - CBAM statement uploads must still accept PDF only.
  - Refuse in plain words: `.xls`, macro files, password-protected files, with "Save as .xlsx and upload that".
  - Done when: each type and each refusal has a test, including a renamed program and an HTML file named `.csv`.
- [ ] **2.3 Read cells exactly** (L, after 2.2). Limits on unpacked size, sheets, rows and columns; never run a formula (use the stored result and mark it); ignore links to other files; handle both Excel date systems, merged cells, hidden sheets and rows, separators, text encodings, European decimals. Reuse the existing number, unit and date readers so there is one set of rules. Ambiguous dates and numbers are asked about.
  - Done when: an over-limit or zip-bomb file is refused quickly and cleanly, and nothing is cut off without saying so.
- [ ] **2.4 Keep the cell each value came from** (M, after 2.3). Sheet and cell stored with the value and shown in review; also written in the source text so it is inside the audit entry.
  - Done when: every stored value names its cell.
- [ ] **2.5 Match columns to figures** (M, after 2.3). Code suggests; a person confirms. Save the match per organisation and layout. If unsure, ask one plain question. Never ask for a domain.
  - Done when: the second file with the same layout needs no matching, and a changed layout is never matched silently.
- [ ] **2.6 Preview and check** (L, after 2.5). Show what will be saved, what will be skipped and why. Detect total rows and repeated rows. One problem row must not block the rest.
  - Done when: files 19, 20 and 21 show all 9 rows, no totals, and the repeated row once.
- [ ] **2.7 Save large files safely** (M, after 2.6). `MAX_BATCH_ENTRIES` is 200 and a document is confirmed in one transaction. Design batches that can resume: no partly saved file looks complete, no row is saved twice after a retry, plan limits hold, the audit chain stays in order.
  - Done when: a 5,000-row file interrupted half-way finishes with exactly 5,000 records.
- [ ] **2.8 Label spreadsheets correctly** (S, needs O8).
  - Done when: a home-made spreadsheet cannot produce Verified by any route, including review.
- [ ] **2.9 Say so** (S, after 2.8). Upload page, `src/lib/marketing/reading.ts`, How it works, PRD. The Nucleos CBAM spreadsheet parser is left as it is.
  - Done when: the site claims exactly what the tests show. Delivery spreadsheets are claimed only after section 3.

---

## 3. Organise it: business records and line items

- [ ] **3.1 Write and approve the design** (M, needs O9). Start from section 7 of `eval/arbor_messy/REPORT.md`: Event (one delivery line, meter period or purchase), Attribute (a text fact), Party, Product, Site, Alias; `DataRecord` gains an optional link to its event. The design must answer:
  - how text facts are certified, superseded and withdrawn, with the same rules as figures;
  - how the audit payload gains new fields **without changing any existing hash** (a version in new entries only);
  - what existing grants and shares may see. *Required: nothing new. A buyer sees no new kind of data until the supplier grants it.*
  - how a document is deleted or withdrawn with all its parts;
  - how a company's suppliers and customers stay private to it.
  - Done when: the owner has approved it.
- [ ] **3.2 Create the tables** (M, after 3.1). Additive migration, row-level security, indexes, no public grants; the backup login can read them; the restore check covers them.
  - Done when: the migration and security CI jobs pass, and a backup and test restore include the new tables.
- [ ] **3.3 Write them in one transaction** (L, after 3.2). Event, text facts and figures certified together or not at all, with HMAC and tier at write time.
  - Done when: a forced failure at each step leaves nothing behind, and chains written before and after verify.
- [ ] **3.4 Stop separate things replacing each other** (M, after 3.3). Two sites' bills for one month and two fuel receipts on one day collide today. Match on meter, site, invoice number or line, not field and dates alone.
  - Done when: cases 06 and 07 and two same-day receipts coexist, and a true correction still supersedes.
- [ ] **3.5 Save documents that hold no figure** (M, after 3.3). Today `ExtractionReview.tsx` and `src/lib/layer2/confirm/request.ts` both require a number. Cover delivery note, purchase order, bill of materials, product and environmental certificates, and chain of custody.
  - Done when: each saves with its compulsory fields, and the duplicate-certificate and expiry rules still work.
- [ ] **3.6 Keep every useful field** (L, after 3.3). All 25 named upload types, against the admissibility spec's compulsory, conditional and optional fields, including text ones. "Other" stays unstructured until its type is known (5.1).
  - Done when: a table test lists each type and field as stored or deliberately not, with the reason. No silent loss.
- [ ] **3.7 Line items** (L, after 3.5, 3.6). Read, show as a table in review, correct row by row, store each with its source.
  - Done when: cases 03 and 10 store every line; case 14 follows once scans are read (4.5); delivery spreadsheets store every row.
- [ ] **3.8 Supplier emissions statements** (S, after 3.6).
  - Done when: case 05 stores its emissions as declared figures, never as calculated ones.
- [ ] **3.9 Match supplier names inside documents** (M, after 3.6). Exact identifier first, then a confirmed alias, then a name score, then a person. Never merge by itself. Private to the organisation.
  - Done when: the four Borusan spellings propose one supplier, a wrong match is refused once and stays refused, and any merge can be undone.
- [ ] **3.10 Products and sites the same way** (M, after 3.9). Meter references identify sites.
  - Done when: two meters give two sites and one product with two names can be joined by a person.
- [ ] **3.11 Make it findable** (M, after 3.7, 3.9). Filter and search by supplier, product, site, reference and date. Trust label on every result.
  - Done when: "everything from this supplier in March" returns all and only that.
- [ ] **3.12 Carry it out of Arbor** (L, after 3.11). Supplier and buyer exports, shares, audit package, API, questionnaires and the access log. Version the audit-package format so old packages still verify.
  - Done when: grant tests prove no path shows more than was granted; old shares still show exactly what they froze.
- [ ] **3.13 Bring existing documents forward** (M, after 3.6). Never rewrite certified records. Offer "Finish organising this document"; a person confirms.
  - Done when: an old document gains its text facts and lines, with its earlier records and hashes unchanged.
- [ ] **3.14 Let CBAM use the organised rows** (L, after 3.7, needs O4's second approval). Nucleos keeps scope, method, relief and returns. The contract carries units and checks codes.
  - Done when: golden set unchanged, boundary check passes, and an invoice number such as `004417` cannot pass as a commodity code.
- [ ] **3.15 Name the new facts** (S, after 3.6). Plain-English definitions in `src/lib/definitions/catalogue.ts`; new versions, never edits to old ones.
  - Done when: no raw field name appears on any screen or export.

---

## 4. Read scans and photos, free

- [ ] **4.1 Compare free OCR engines** (M, needs O7). Self-run only, nothing sent to another company. Score on cases 13, 14, 15 and 18, the unreadable case 16, and real photos: digits right, time, memory, deploy size. Include running it as its own small service; Nucleos's bundle is already near its limit, so not inside Nucleos.
  - Done when: an engine and a home are chosen on numbers, or the result is "none is good enough" and the owner is told.
- [ ] **4.2 Turn scanned PDF pages into images** (M, after 4.1). Only pages with no text; keep the true text of the rest.
  - Done when: a mixed PDF reads both kinds and marks which is which.
- [ ] **4.3 Prepare the picture** (M, after 4.1). Rotate, straighten, crop, contrast. Accept iPhone HEIC and TIFF, with the same gate rules as 2.2.
  - Done when: each format has a test and a damaged image is refused politely.
- [ ] **4.4 Judge quality without a model** (S, after 4.1).
  - Done when: case 16 is refused and case 13 is not.
- [ ] **4.5 Feed the words to the existing readers** (M, after 4.2, 4.3, 4.4). Keep each word's position and confidence. Below 0.85 is flagged. Digits that look alike, and every quantity, unit, date and code from a picture, are shown for checking beside the image.
  - Done when: no figure from a picture is saved without a person seeing it next to its source.
- [ ] **4.6 Scanned customs and invoices** (M, after 4.5). Send OCR text to Nucleos with its real quality, so nothing arrives looking certain.
  - Done when: an OCR thousand-fold slip is flagged, never silent.
- [ ] **4.7 Always allow typing it in** (M). Today a scanned customs or invoice file is refused. Let the person type the figures; they are Declared.
  - Done when: no readable-by-a-person document is a dead end.
- [ ] **4.8 Keep it reliable** (M, after 4.5). Time limits, page limit stated, retries, the stalled-document sweep, and "could not be read yet" never becoming "rejected".
  - Done when: a killed job recovers, and a 30-page scan finishes or says what it did not read.
- [ ] **4.9 Correct the words** (S, after 4.8). `UNREADABLE_MESSAGE`, upload page, marketing, privacy text.
  - Done when: nothing says scans cannot be read, and nothing claims more than 4.5 measured.

---

## 5. Sort it automatically

- [ ] **5.1 Recognise the document type** (M). Rules first, no AI. Compare with the user's choice if given. If unsure, ask one plain question; never a menu of 26.
  - Done when: at least 95% right on the held-out real set, and case 30 is caught.
- [ ] **5.2 Let a person change the type** (M, after 5.1). New route; reads the document again as the new type. Before saving only; after saving, withdraw and redo.
  - Done when: an emailed "Other" document can become a bill and be saved.
- [ ] **5.3 Upload without choosing a type** (M, after 5.2). Many files at once, up to a stated limit (20 today), and whole folders.
  - Done when: the 34 test files go in at once with no typing, and each ends as read, asked about or refused with a reason.
- [ ] **5.4 Recognise a repeated file** (M). SHA-256 on every document, per organisation, from every route: upload, direct upload, email, API. Fill in existing files from storage. Ask; do not block, because a company may have a reason.
  - Done when: case 33 says "already uploaded" before reading; two different bills for one month do not; two simultaneous uploads cannot both slip through; one company never learns another holds the same file.
- [ ] **5.5 Read a document again** (M). With a newer reader, keeping the earlier reading and who decided.
  - Done when: a photo uploaded before section 4 can be read without a second upload, and confirmed records do not change.
- [ ] **5.6 Several documents in one PDF** (M, after 5.1). At least detect it and ask.
  - Done when: two bills in one file never become one.
- [ ] **5.7 Email intake** (L, after 5.2, 2.3, needs O10). Accept the same files as upload, read useful body text, apply the upload allowance (today email skips it), and repeat-file check.
  - **Trap:** the sender's address can be faked. Report what was not accepted **inside Arbor and to the organisation's own users**. Never send figures to the sender.
  - Done when: cases 22 and 23 are handled and nothing is dropped silently.
- [ ] **5.8 Text and saved-email uploads** (S, after 5.7). Plain text and `.eml`.
  - Done when: both are read or refused with a reason, with attachments treated as their own documents.
- [ ] **5.9 Read request emails without AI** (M, needs O10). Reuse `src/lib/query-interpreter/keyword-parser.ts`. Say which words were not understood. Still held for the supplier to send.
  - Done when: a plain request drafts an answer, an unclear one asks, and nothing is sent automatically.
- [ ] **5.10 CBAM narrative without AI** (M, low priority, after 9.4). A fixed template from case facts, in place of the model.
  - Done when: every sentence traces to a stored fact. Leave until a customer asks.
- [ ] **5.11 XML and Word** (S, needs O11).
  - Done when: the PRD and the refusal message agree.

---

## 6. Check it, and show where it came from

- [ ] **6.1 Checks inside one document** (M, after 3.7). Lines add up to the total; quantity times price matches the amount; present reading minus previous equals consumption; plausible ranges by kind; valid periods. Validation only: results are flags, never new figures.
  - Done when: each has a passing and a failing example, and an impossible 10^30 kWh cannot pass quietly.
- [ ] **6.2 Checks between documents** (M, after 3.11). Rebuild `src/lib/validation/cross-validation.ts` on events and products. Several rules compare names nothing stores, such as `total_quantity`, and some compare a weight with a quantity that may be a count.
  - Done when: every rule has a test that fires, rules that cannot fire are gone, and each user sees plain words.
- [ ] **6.3 Keep the physical checks working without the brain** (M). `src/lib/constraints/run-constraint-validation.ts` runs on every confirmation and is silent when `brain/` is down. Move these simple rules into TypeScript with identical results first; then the brain is not needed for saving.
  - Done when: both give the same answers on the same inputs, and the checks run with the brain off.
- [ ] **6.4 Highlight the source** (L, after 2.4, 4.5). Page and box, or sheet and cell, shown in review.
  - Done when: every stored value from section 2 onwards can be shown in place; older records say that only their text was kept.
- [ ] **6.5 Make flags worth reading** (S, after 6.2). On the real set, count flags that were real problems.
  - Done when: at least half are, and no value wrong by 10 times or more is unflagged.

---

## 7. Simplify

### 7A. Switch off, keep the code (needs O2 and 0.2)

- [ ] **7.1 One list of switches** (M). One module, off by default, enforced **on the server** as well as hidden in menus. Off means: page unavailable, route refuses, scheduled work stops, data stays. Anything 0.2 found in use stays on for that organisation.
  - Done when: a test walks every switch and proves page, route and job are all off.
- [ ] **7.2 Connectors** (S, after 7.1). SAP, Oracle, NetSuite, HMRC. Stored credentials stay encrypted.
  - Done when: hidden, refused, no sync runs.
- [ ] **7.3 Company sign-in, user provisioning and webhooks** (S, after 7.1).
  - **Trap:** switching off sign-in must never lock out an organisation that uses it. Inbound email, Sentry and WorkOS signatures share webhook code: switch off **outgoing customer webhooks only**.
  - Done when: new setup is hidden, existing users still get in, and those three still verify.
- [ ] **7.4 Auditor and verifier portals** (S, after 7.1). The audit package and the public verification page stay on.
  - Done when: portals refuse politely, and no existing auditor or verifier loses access without notice.
- [ ] **7.5 Benchmarks and institutional page** (S, after 7.1). Keep consents as given. Update sitemap and links.
  - Done when: no screen, link or public claim mentions a benchmark that cannot be seen.
- [ ] **7.6 Definition agreements and steward screens** (S, after 7.1).
  - **Trap:** keep the definitions themselves (labels, exports and units use them) and keep flag routing, due dates and the escalation job, which the dashboard and the checks use. With no steward named, flags must still reach an administrator.
  - Done when: exports are unchanged and no flag is left with nobody.
- [ ] **7.7 Confidence learning** (S, after 7.1). Stop the calibrate job while AI is off. Keep recording corrections; they are the future training data. Keep the accuracy job's alerts unless they have nothing to watch.
  - Done when: no empty nightly job runs, and corrections are still stored.
- [ ] **7.8 Agricultural types** (S, after 7.1). Hide from new uploads only.
  - Done when: existing agricultural documents still open, export and verify.
- [ ] **7.9 Make public claims match** (S, after 7.2–7.8). Security page (single sign-on, roles), pricing, API docs, Terms, DPA. No legal meaning changes without counsel.
  - Done when: every public claim is true of what a customer can use.

### 7B. Inbox, Data, Share (needs O12; after sections 1, 2 and 3)

- [ ] **7.10 Inbox** (L). Joins Home, Uploads, Documents and Review: what arrived, what needs checking, what is ready. Add files is the one main action.
  - Done when: a file can be followed from arrival to saved in one place.
- [ ] **7.11 Data** (M, after 1.2, 1.4, 1.5, 3.11). Records, gaps, "Add a figure", download, for suppliers and buyers.
  - Done when: an SME finds and downloads a figure without help, and the separate Export page is gone.
- [ ] **7.12 Share** (M). Requests, questionnaires, what you shared, who has access, revoke. Asking others for data stays available.
  - Done when: every current sharing action is reachable in two steps.
- [ ] **7.13 One simple home** (M, after 7.10). Retire the organisation and personal dashboards and the extra readiness measures on them. **Keep** assigning a check to a colleague, deadlines and the buyer's supplier readiness on Suppliers.
  - Done when: nobody loses a task, deadline or notification.
- [ ] **7.14 Menu and old addresses** (M, after 7.10–7.13). Inbox, Data, Share, Settings; Suppliers for buyers; CBAM only when on; operators keep Enquiries and Matches. Redirect every old page and keep its filters: `/dashboard`, `/upload`, `/upload/[id]/review`, `/documents`, `/review`, `/records`, `/requests`, `/inbound-requests`, `/questionnaires`, `/shares`, `/access`, `/export`. Update emails, notifications, back links, sign-in landing and tests.
  - Done when: every link in every past email still arrives somewhere right.
- [ ] **7.15 Plain words first** (S, after 7.10). "Check this date", "You typed this in". Confidence and audit detail on request for suppliers; full detail stays for buyers.
  - Done when: `plain-copy.test.ts` covers the new screens, and tier labels are still visible everywhere.
- [ ] **7.16 Put "upload, check, use" first** (S, after 7.14). Onboarding, empty states and first-use screens.
  - Done when: a new company reaches its first saved record within 10 minutes of signing up (PRD §24).
- [ ] **7.17 Watch three people use it** (M, after 7.16). Real office managers, own files, no help.
  - Done when: each finds and downloads a figure unaided, or the blocker is fixed and retested.

---

## 8. Delete (needs O3)

Each is its own pull request. First run a search for every import, route caller, scheduled job, script and document link, and paste it in the pull request. Keep the previous release ready to restore.

- [ ] **8.1 Zero-knowledge code** (S). `src/lib/zk` and its admin route. **Keep Merkle:** audit packages and `/verify-merkle` use it.
  - Done when: audit packages and the public verifier still pass.
- [ ] **8.2 Graph** (S). `src/lib/graph`, the admin route and `src/app/api/cron/project-graph`, which no schedule calls. **Keep company matching** (`entity-resolution`, Matches screen).
  - Done when: matching still works.
- [ ] **8.3 Flow** (S). `src/lib/flow`, its client and admin route.
  - Done when: nothing imports them and all gates pass.
- [ ] **8.4 Constraint scan route only** (S). `src/app/api/admin/constraints/scan`. **Keep `run-constraint-validation`** and everything it uses.
  - Done when: confirming a document still raises physical flags.
- [ ] **8.5 Schema inference** (S). Its admin route and client. Keep `src/lib/review/information-gain.ts`, which orders the review screen.
  - Done when: review order is unchanged.
- [ ] **8.6 Privacy benchmarks** (S). The admin route, its client, `dp-benchmark-input`, `dp-release-ledger`, `entity-canonical`, `public-bounds`. **Keep `sector-benchmark`**, which is only switched off.
  - Done when: ordinary benchmarks can still be switched back on.
- [ ] **8.7 Their brain endpoints** (S, after 8.3, 8.5, 8.6). Flow, privacy and schema inference in `brain/`, with their tests. Release Arbor first, then the brain. Keep calibration, fusion, resolution and constraints: fusion is needed when AI returns.
  - Done when: both are live and healthy.
- [ ] **8.8 Unused dashboard parts** (S, after 1.5). `AttentionBlock`, `ProvenanceBar`, `SetupChecklist`, `overview-attention`, `overview-totals`. Check `unit-integrity` first: it finds records in the wrong unit and is reached only through `overview-attention`. Either use it in 6.1 or record why not.
  - Done when: nothing imports them and no check was lost by accident.
- [ ] **8.9 Nucleos description classifier and grid factors** (S, separate owner approval, rule 8). Only tests use them. **Keep `chain_seal`** (used by `scripts/seal-nucleos-chain.mjs`) **and `cbam_free_allocation`** (in the golden set).
  - Done when: golden set unchanged, all Python tests pass.
- [ ] **8.10 Leave the tables.** `GraphNode`, `GraphEdge`, `DpBenchmarkRelease` stay in the database and schema. Dropping them is a later, separate decision after a verified backup.
  - Done when: the schema and migration check still agrees.
- [ ] **8.11 Stale words** (S). README says Nucleos has "legacy front ends"; they were removed on 27 September 2026. Remove other dead references found on the way.
  - Done when: a search for each deleted name finds only history.

---

## 9. CBAM: freeze and keep it right

- [ ] **9.1 Write down the freeze** (S, needs O1). Allowed: wrong results, legal changes, rates, security, and the separation in 1.7, 1.8 and 3.14. Not allowed: new features.
  - Done when: it is in `nucleos/CLAUDE.md` and the PRD.
- [ ] **9.2 Rates up to date** (S). Review the HMRC rate pull requests, #235 and #237, against HMRC's own files. Two are open, so check whether the later one replaces the earlier. Merge on the owner's word; check Nucleos `/ready`.
  - Done when: the rates workflow is green, and every month HMRC has published is in main.
- [ ] **9.3 Check 1 January 2027 readiness** (S). UK rates published or not, page dates, "not held" messages, scope wording.
  - Done when: each is checked against GOV.UK with the date noted.
- [ ] **9.4 One real case end to end** (M, existing item B2). Declaration, supplier link, return.
  - Done when: it completes with no manual database fix.
- [ ] **9.5 Keep watching two formats** (existing B3a and B4). EU annual declaration schema; HMRC return layout.
  - Done when: a date and result is noted each quarter.
- [ ] **9.6 Audit narrative** (existing B1). It needs AI, so it waits.
  - Done when: B1 in `docs/engineering-todo.md` says it is waiting on the AI decision.

---

## 10. Finish and prove it

- [ ] **10.1 PRD v1.5** (M). Simplicity, intake formats, business records, menu, what is switched off, a change-log reason for each removal.
  - Done when: no PRD statement is false of the product, and any "later" says later.
- [ ] **10.2 Admissibility spec** (M, owner approves). Spreadsheets (O8), pictures, text facts, the "is it yours?" answer.
  - Done when: code, spec and tests agree rule by rule.
- [ ] **10.3 CLAUDE.md, README, API docs, memory** (S).
  - Done when: a fresh session works from them without being corrected.
- [ ] **10.4 Security and privacy** (M). Risk register, WISP, retention, deletion of a person's data, sub-processor list, for new file types, real documents and supplier names. Review each new intake route as an attacker would.
  - Done when: no high finding is open.
- [ ] **10.5 Backups** (S). New tables and file types are in the nightly backup and a test restore.
  - Done when: a spreadsheet, a photo and an event come back intact.
- [ ] **10.6 Public site** (M). Home, How it works, pricing, CBAM page.
  - Done when: each claim has a passing test behind it.
- [ ] **10.7 Final acceptance** (M). The held-out real set, then a new SME with its own mixed folder in production.
  - Done when every line is true:
    - the 0.6 targets are met;
    - all 34 invented cases end as stored, asked about or refused with a reason;
    - a supplier, product, site, reference and line item can be searched and downloaded;
    - the company leaves with a spreadsheet it understands, unaided;
    - it never met CBAM unless it asked to;
    - every audit chain, old and new, verifies;
    - no paid AI call was made.

---

## Order

| Stage | Do | Also allowed at the same time |
|---|---|---|
| A | O1–O8, 0.1–0.3, 9.1–9.3 | 0.4 as soon as documents arrive |
| B | 1.1–1.10, 4.7 | 7.1–7.9, 8.1–8.6, 8.8 and 8.11, after their approvals |
| C | 2.1–2.9 | 0.5, 0.6, 5.4, 6.3, 8.7, 8.9, 9.4 |
| D | O9, then 3.1–3.13 and 3.15 | 4.1 (comparison only) |
| E | 4.2–4.6, 4.8, 4.9 | 3.14, 5.5 |
| F | 5.1–5.3, 5.6–5.9, 5.11 | 6.1, 6.2, 6.5 |
| G | 6.4, O12, 7.10–7.17 | 5.10 only if asked for |
| H | 10.1–10.7 | |

Standing items: 8.10 and 9.5 and 9.6 hold throughout. If real documents arrive late, B and C may start, but **nothing is called accurate until 0.5 has run**.

Stop and ask the owner if: an old audit chain fails, a golden case moves, a grant test shows more than before, a paid call would be needed, or 0.2 finds a customer using something on the list.

## Not in this plan

Automatic saving; the old Nucleos front ends; the separate Query page; paid AI for customers (C4, parked); new trust, maths, governance or CBAM features; passkeys; a mobile portal; dropping any database table.

## Where each report finding is handled

| Finding | Item |
|---|---|
| Spreadsheets and CSV refused | 2.1–2.9 |
| Scans and photos unread | 4.1–4.9 |
| Unfamiliar layouts weak | 0.4, 0.5, 2.5, 3.6 |
| Records hold one number only | 3.1–3.6 |
| Seven types cannot be saved | 3.5, 3.6, 5.1, 5.2 |
| Suppliers, products, sites, line items lost | 3.7, 3.9–3.12 |
| Supplier emissions statement unread | 3.8 |
| User picks from 26 types | 5.1–5.3 |
| Repeated files; sites that look like duplicates | 5.4, 3.4 |
| No reading again with a better reader | 5.5 |
| Supplier cannot export | 1.1, 1.2 |
| No manual-entry screen | 1.3, 1.4 |
| Gaps view lost | 1.5 |
| Request emails unread | 5.9 |
| Email and text intake; silent drops | 5.7, 5.8 |
| Narrative off | 5.10, 9.6 |
| "Upload, check, use" lost prominence | 7.10, 7.16 |
| Invoices forced through CBAM; invoice total; EORI message | 1.6–1.8, 3.14 |
| Wrong company; net above gross | 1.9, 1.10 |
| Weak and dead checks | 6.1–6.3, 6.5 |
| No page or cell link to the source | 2.4, 6.4 |
| Accuracy set empty; invented samples; not in CI | 0.3–0.6 |
| Experiments to delete | 8.1–8.9 |
| Features to switch off | 7.1–7.8 |
| Master plan as an endless list | 0.1 |
| Dashboards, readiness, Uploads and Review split, jargon | 7.10, 7.13–7.15 |
| CBAM: keep, freeze, separate | 1.7, 1.8, 3.14, 9.1–9.6 |
| PRD promises that are not true | 5.11, 10.1 |
| Things to keep (audit chain, labels, review, access, sharing, backups) | Rules 5–7, 3.1, 3.12, 10.4, 10.5 |
| Five decisions in the report | O1, O2 and O3, O5 and O6, O7, O4 |
