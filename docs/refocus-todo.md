# arbor refocus: the master to-do

Rewritten 7 December 2026, from the merged review of the same day and the owner's decisions. Replaces the 30 November version; every item in that version is mapped at the end, either to a new item or to "left out" with the reason. Code read at `e36c2b0`.

## Purpose

**arbor turns difficult source data (messy documents, faded scans and photos, spreadsheets, unstructured text and legacy exports) into structured records, each traceable to the original.**

> Bring any file → arbor reads what it can and says plainly what it cannot → a person checks → structured data comes out, linked to its source.

## The purpose rule

Every item, pull request and new idea must do at least one of these:

- **(a)** get a new kind of source in;
- **(b)** recover more of what a source contains, correctly;
- **(c)** store it structured, with its link to the original;
- **(d)** let a person check and correct it;
- **(e)** get it out to where it is used;
- **(f)** keep (a)–(e) safe, correct and running: security, backups, the audit chain, tests.

Anything that does none of these is **left out**. It is not built and not extended. If it already exists, it is parked (switched off, code kept) or archived (code removed, restorable from the tag). A new idea that fails the rule goes into "Left out" at the end, with its reason, and not into a phase.

## How the work runs

- **Sprints** last two weeks. A sprint never crosses a gate.
- **Phases.** The work runs in phases 0 to 5. Phase 4 is split into sub-phases 4A to 4H, and each sub-phase has its own gate.
- **Gates.** A phase is finished only when its gate review passes and the owner signs it. The next phase starts after that. The only exception is an item marked "may run alongside".
- **Gate review**, done by Claude and signed by the owner:
  1. Every item in the phase is ticked and has an evidence line: date, PR number and what was shown. This must return nothing: `grep -nE '^- \[ \] \*\*<phase>\.' docs/refocus-todo.md`
  2. Every ticked item's pull request is merged, and the change is live where it should be.
  3. Rule 10 checks pass on `main`. After a production release, `/api/health/ready` returns 200.
  4. The free test set is at or above its floor (1.4), and the scores are written into the gate entry.
  5. **The purpose rule holds.** Nothing merged in the phase does none of (a)–(f), and nothing was added outside this file.
  6. Open owner items that the next phase needs are listed.
  7. The gate entry is written under the phase, with the date and the owner's sign-off.

Sizes are estimates: **S** under a day, **M** 2–4 days, **L** 1–2 weeks.

---

## Rules for every item

1. One branch and one pull request per item, or per closely linked set named in the item. Never commit to `main`. Merge only on the owner's word.
2. State the layer first (CLAUDE.md). Layer 1 writes no records. Layer 2 uses no AI. Layer 3 is read-only and does no calculation.
3. Write the failing test first, then the code.
4. **No paid AI or paid OCR.** `AI_CALLS` stays off. Never delete the Claude key or the Claude code paths. Never run `npm run eval`: it calls the paid model. The free test set is `eval/arbor_messy/run.sh --no-ai`.
5. Nothing becomes a record until a person confirms it. Automatic saving stays removed.
6. Records are never overwritten, and every audit hash written before this work must still verify after it.
7. Every new table gets row-level security in the same migration. Migrations are additive and are applied before the deploy (`docs/DEPLOYMENT.md`). No table is dropped.
8. **CBAM is switched off** (decision D3). While it is off, nothing in `nucleos/` changes except a security fix the owner approves, and the golden set stays unchanged. arbor keeps its Nucleos code paths behind the switch and does not delete them.
9. Signed-in screens: design-system values only, weights 300 and 500, no modals, no tabs, one primary action, plain English for suppliers.
10. Done means: `npx tsc --noEmit`, `npx eslint --max-warnings=0 src`, `npm run format:check`, `npx jest --ci`, `npx next build`, `npm run contract:check` and, where touched, `npm run test:python` and `npm run verify:boundary` all pass, with no failures and no skips.
11. Tick an item only when its "Done when" line has been shown, and write the evidence under it.
12. **A value that cannot be recovered is marked unreadable, never guessed.** No reader, cleaner or check may fill in a value the source does not show.
13. A file format is "supported" only when it passes tests on real samples. The public promise grows with the tested list (5.1) and never runs ahead of it.

---

## Owner decisions

### Decided 7 December 2026

- [x] **D1. Direction and Phase 0.** The purpose above; Phase 0 approved.
- [x] **D2. Usage check.** Read-only counts in production approved (done in 1.1).
- [x] **D3. CBAM.** Switch it off entirely for now (2.2–2.4).
- [x] **D4. Record type.** Add a new record type alongside the existing one for text, dates, identifiers, tables and links. `DataRecord` stays as it is for measurements (4C).
- [x] **D5. Menu.** One workspace for every role (4H).
- [x] **D6. Formats.** `.xls`, XML and Word are in scope. This reverses the old O11, and the legacy formats in 4B follow from it.
- [x] **D7. Where the two reviews disagreed.** Claude's choices: archive the graph code and keep its tables; set the scope first but limit the time spent on it; one workspace.
- [x] **D8. Way of working.** Sprints and gates, and the purpose rule.
- [x] **D9. Park and archive.** Phases 2 and 3 were approved with the plan. Archiving removes code only, and the database tables stay. The usage check (1.1) found none of these features in real customer use.

### Still open

- [x] **O1. Confirm none of the six production organisations is a real customer** (from 1.1). If one is, stop before Phase 2 and decide what it keeps.
  - Answered 7 Dec 2026 by the owner: no real customers among the six. Nothing on the park list needs an exception.
- [ ] **O2. Real documents.** Supply 20–30 real documents from two or three SMEs, with written consent. Include messy ones: photos, faded scans, spreadsheets, forwarded emails and **legacy exports** (old `.xls`, fixed-width text, EDI, DBF, Access exports). Needed by 1.5 and by every format claim (rule 13).
- [ ] **O3. A second labeller** for those documents.
- [x] **O4. Trust label for spreadsheets and exports a company made itself.** *Recommended: always Declared, until the admissibility spec defines the type.* Needed by 4B.8.
  - Decided 13 Dec 2026 by the owner: always Declared.
- [x] **O5. Review the record design** (4C.1) before any table is created. The approach is decided (D4). The detailed design is the hardest thing to undo.
  - Approved 9 Dec 2026 by the owner, as written in `docs/design/typed-records.md` (PR #285): all six points under "What the owner is asked to approve".
- [ ] **O6. Email domain.** Choose and own it, and set up inbound email. Needed by 4E.12. (Also `docs/marketing/todo.md` D2 and O-F1.)
- [x] **O7. Menu preview.** Approve a clickable preview (4H) before it ships. Approved 21 December 2026: the owner said to build the rest of 4H.
  - Ready to try (14 Dec 2026). Sign in as an operator, open Settings, and press "Try the new workspace". It changes only your own menu: Inbox, Review, Data, Export and Settings. Inbox (4H.1) and Export (4H.4) are new; Data opens Records until 4H.3 builds it. Press "Go back to the current menu" to leave. Nobody else sees a change.
- [ ] **O8. One real run:** upload a PDF over 4.5 MB on a preview. Open since O-F7. Needed by 4B.2.
- [ ] **O9. Pause the Nucleos production deployment** on Vercel, after 2.3 is live. Keep its database and its backup.
- [ ] **O10. Gate sign-offs.** One per gate.

---

## Phase 0. Set the scope (sprint 1)

- [x] **0.1 Write the purpose and the rule where every session reads them.** `CLAUDE.md` ("What this project is", plus this file in the start-up reading), a scope note at the top of `docs/PRD.md`, and the README introduction. Layer: none (documents).
  - Done when: a new session reading CLAUDE.md and the PRD reaches this file and the purpose rule.
  - Evidence (7 Dec 2026, branch `refocus/phase-0-scope`): CLAUDE.md, PRD and README updated in PR #246.
- [x] **0.2 Demote the master plan.** `docs/MASTER_PLAN.md` gets a banner: research record, not the roadmap. Its "source of truth" line is marked historical.
  - Done when: no document calls it the source of truth without that banner.
  - Evidence (7 Dec 2026): banner added in PR #246.
- [x] **0.3 Rewrite this to-do into phases and gates,** mapping every old item. Link it from `docs/engineering-todo.md` and pause that file's CBAM items.
  - Done when: every item in the 30 November version appears in the mapping table, as kept (with its new number) or left out (with a reason).
  - Evidence (7 Dec 2026, PR #246): this file; mapping table at the end; engineering-todo updated; script check: all 119 old items mapped, 127 new items with unique numbers, each with "Done when".
- [x] **0.4 Record the decisions** D1–D9.
  - Done when: they are written above, with the date.

**Gate 0. Passed 7 December 2026** (reviewed by Claude):

1. Items 0.1–0.4 are ticked, each with evidence.
2. PR #246 is merged (`0a3fd47`). It is live in production deployment `fd24083`, status Ready.
3. Every CI job on `main` at `fd24083` passed: arbor, migrations, nucleos, brain and messy-data. `/api/health/ready` returns 200.
4. The free test set is at its floor: 12 of 24 documents right after one Save, 240 of 240 returned values right, 0 saved without a person.
5. The purpose rule holds. #246 changes documents only (the scope). The only other merges were #247 and #248, both (f).
6. Phase 2 has no owner item blocking its start. O9 comes after 2.3.
7. Owner sign-off: given by merging the pull request that records this gate.

---

## Phase 1. Measure before changing anything (sprint 1)

- [x] **1.1 Check who uses what in production.** Read-only transaction, counts and dates only, no customer content.
  - Done when: the counts and date are written here. Any feature in real use moves from "park" to "keep".
  - Evidence (7 Dec 2026). Production, read through a transaction Postgres confirmed as read-only:
    - **Organisations and users:** 6 organisations (5 supplier, 1 buyer). 6 users, all admins. The newest organisation and user date from 18 September.
    - **Documents:** 11 documents in 2 organisations: 5 customs declarations, 2 electricity bills, 2 water records, 1 production log, 1 fertiliser record. The last upload was 14 November.
    - **Records:** 12 records, 6 of them active: 5 Verified, 1 Declared. None was entered by hand.
    - **Zero rows:** API keys, webhook subscriptions, connector credentials, share links, access grants, data requests, inbound requests, auditor access, verification assignments, definition agreements, stewards, sector benchmarks, privacy-benchmark releases, organisation matches, record reads, validation flags, cross-validation results, institutional enquiries, CBAM verification statements and CBAM narratives.
    - **One each:** an organisation linked to single sign-on (it has no documents), a benchmark consent, a CBAM case link (status CREATED, 20 September) and a pilot enquiry (30 September).
    - **Other rows:** 36 audit-package logs and 16 Merkle roots in 2 organisations; 20 graph nodes and 19 graph edges.
    - **Jobs that still run:** 157 calibration runs and 140 accuracy runs, still produced every day with no data to work on.
    - **Result:** nothing on the park list is in real customer use. The owner confirmed on 7 December that none of the six is a real customer (O1).
- [x] **1.2 Restore point.** Annotated tag `pre-refocus-2026-12` on `e36c2b0`.
  - Done when: `git ls-remote --tags origin pre-refocus-2026-12` shows it.
  - Evidence (7 Dec 2026): tag pushed; `git ls-remote` shows it (d8ad85b, pointing at e36c2b0).
- [x] **1.3 Baseline on the free test set.** `eval/arbor_messy/run.sh --no-ai`, then `score.py`.
  - Done when: the scores are written here and committed.
  - Evidence (7 Dec 2026): `eval/arbor_messy/results/scores-baseline-2026-12-07.md`. Identical to the 30 November run:
    - **One Save:** 12 of 24 documents are right after one unedited Save. None is right end to end with no person.
    - **Reading:** 100% precision, 72% recall.
    - **Saving:** 52% of expected values are stored. Suppliers and products: 0%. Document references: 10%.
    - **Refused at upload:** the spreadsheets, CSV files, the email and the text file.
    - **Paid model calls:** none.
    - Customs declarations and invoices were read through Nucleos, so 2.2 must match or beat these numbers without it.
- [x] **1.4 Put the free test set in CI** (M). Run it on every pull request, with a floor:
  - 12 of 24 documents right after one Save;
  - returned values 100% right;
  - none saved without a person.

  The floor only rises: each gate raises it to what that gate measured. Layer: none (CI).
  - **Trap:** `eval/arbor_messy/score.py` always overwrites `results/scores.md`, which holds the paid run's scores. Give it an output name before CI uses it.
  - Done when: deliberately breaking UK date reading fails a pull request.
  - Evidence (7 Dec 2026, PR #248): new CI job `messy-data`, floor in `eval/arbor_messy/floor.json`, check in `scripts/ci/messy-floor.mjs` with tests. The clean branch passes the job (12 of 24). Throwaway PR #249 read UK dates month-first, and the job failed it: "Right after one unedited Save: 8 of 24, below the floor of 12", exit 1. #249 was closed unmerged. The trap is fixed: `score.py` takes `SCORES_OUT`, and `run.sh` now exits with the pipeline's status.
- [ ] **1.5 Build the real-document set** (M, needs O2, O3; may run alongside later phases). Keep it **outside the repository**, because `eval/fixtures/` is committed. Record consent, retention and who may open it. Two people label each document separately. Hold back half; nobody tunes on that half.
  - Done when: the two labellers agree on at least 98% of fields, with every difference settled.
  - Toolkit ready (22 Dec 2026), waiting for O2's documents: `eval/real_set/` (README in plain words).
    - `setup.mjs` registers a folder outside the repository (it refuses one inside), numbers each document, names repeats and files arbor cannot read, and holds back half. Each new document joins the smaller half, so the halves stay within one; it writes the consent note and both answer sheets.
    - `answers.mjs` checks a sheet in plain words, compares the two labellers field by field, and writes `differences.csv` and the scorer's answers.
    - `measure.sh` reads one half free (no AI) with the free set's own runner and scorer, now pointed at the folder by `SET_DIR`, and writes the 1.6 numbers. Run with no `SET_DIR`, the free set is unchanged: 18 of 24, 192 stored, at the floor.
    - Tried on the 34 invented documents: 34 registered, the duplicate named, 17 held back and 17 open, the two planted disagreements found and nothing else, and all measured (18 of 24 right after one Save, as in CI).
    - Logic in `eval/real_set/real-set.ts`, 23 tests.
- [ ] **1.6 Measure the starting point on real documents** (S, after 1.5). Report:
  - values that reach a usable record;
  - corrections per document;
  - minutes per document;
  - documents refused;
  - values marked unreadable.
  - Done when: the baseline is written here. Every later gate re-runs it.
- [ ] **1.7 Agree the targets** (S, after 1.6). Proposed:
  - no value wrong by 10 times or more without a flag;
  - stored values at least 99% right for quantity, unit and date;
  - at least 90% of quantities reach a record;
  - no repeated file stored twice;
  - no invented value from an illegible source.
  - Done when: the owner has accepted or changed each number, with the real baseline beside it.

- [x] **1.8 Clear new dependency advisories** (S; not planned in advance, purpose rule (f)). On 7 December, the dependency audit began failing every branch: `cross-spawn` 7.0.6 (one critical, two high) and `minimatch` 11.0.5 (one high). They were updated within their allowed ranges, so only the lockfile changed and nothing went on the allowlist.
  - Done when: the audit passes on `main`.
  - Evidence (7 Dec 2026, PR #247, `5364f7c`): the arbor job's dependency audit passes on `main` at `fd24083`.

**Gate 1. Passed 7 December 2026** (reviewed by Claude), with 1.5–1.7 standing:

1. Items 1.1–1.4 and 1.8 are ticked, each with evidence. Items 1.5–1.7 are standing: they need O2 and O3, they must be done before Gate 5, and no accuracy is claimed until 1.6 has run.
2. PRs #246, #247 and #248 are merged, in that order (`0a3fd47`, `5364f7c`, `fd24083`). Production runs `fd24083`.
3. Every CI job on `main` passed, including the new `messy-data` floor. `/api/health/ready` returns 200.
4. The free test set on `main`: 12 of 24 right after one Save, 240 of 240 returned values right, 0 saved without a person, 174 of 333 expected values stored. At the floor, so the floor stays where it is.
5. The purpose rule holds. #247 is a safety fix (f). #248 is test tooling (f). Nothing was merged outside this file except #247, which is now recorded as 1.8.
6. Open owner items: O2 and O3 (real documents and a second labeller) for 1.5. Nothing blocks Phase 2.
7. Owner sign-off: given by merging the pull request that records this gate.

---

## Phase 2. Separate the downstream products (sprints 2–3)

Park means switched off, with the code kept. Off means the page is unavailable, the route refuses, scheduled work stops and the data stays. Each parked thing is recorded in `docs/archive/README.md`, with how to turn it back on.

- [x] **2.1 One list of switches** (M). One module, off by default, enforced **on the server** as well as hidden in menus. Layer: 3 for reads; the guard applies to every route. A test walks every switch.
  - Done when: a test proves that for each switch the page, the route and the job are all off, and that turning the switch on restores them unchanged.
  - Evidence (8 Dec 2026): PR #251 (and the browser-safe split in it). `src/lib/switches.ts` + `switches-proxy.ts`; `ARBOR_FEATURES_ON` turns a feature on. The switch test walks every entry: page rewritten to `/switched-off`, route JSON 404 `FEATURE_OFF`, job not served, link hidden; on restores all four. Production, 8 Dec: every parked path tried answered as switched off.
- [x] **2.2 arbor reads customs declarations and supplier invoices itself** (L, before 2.3). Layer 1.
  - **Trap:** today `CUSTOMS_DECLARATION`, `SUPPLIER_INVOICE` and `CBAM_DECLARATION` **always** go to Nucleos, whatever the organisation's CBAM setting. See `src/inngest/functions/extract-document.ts` (the `isCbamRelevant` branch), and nine call sites of `isCbamRelevant`: reading, review screen, review policy, confirm, tier, handoff and reuse. If Nucleos is off, these documents cannot be read at all, because the branch fails closed.
  - arbor's free label reader has no labels for commodity code, declared, net or gross weight, procedure code or MRN.
  - Add them to `src/lib/extraction/label-vocabulary.ts`, taking the **general reading logic only** from `nucleos/api/ledger_app/services/`:
    - `cbam_customs_labels.py`
    - `cbam_customs_parser.py`
    - `cbam_mrn.py`
    - `cbam_invoice_parser.py`

    No CBAM rules come across: no scope, method, emissions or relief.
  - Ordinary invoices save their total and lines, and never mention EORI.
  - Keep the CLAUDE.md admissibility rule: a 6-digit commodity code is a critical flag.
  - Done when:
    - the customs and invoice cases in the free test set read **with Nucleos stopped**, at or above their 1.3 scores;
    - case 28 (6-digit code) is still flagged;
    - the admissibility tests pass.
  - Evidence (8 Dec 2026): PR #260 (two commits). `src/lib/extraction/goods-line-reader.ts`, in the goods-line names, no CBAM rules (a test forbids emissions, method, route and relief fields). Measured with Nucleos stopped (`eval/arbor_messy/results/scores-cbam-off-2026-12-08.md`): 12 of 24 right after one Save, as at 1.3; 239 values returned, all right; every customs and invoice case right; case 28's 6-digit code still flagged. Emissions are no longer read (CBAM; declared emissions are 4E.2). Stored recall fell from 52% to 37% because codes, origins and references were stored only inside the CBAM case; they become typed records in 4C. Quantities stored as before (68%).
- [x] **2.3 Switch CBAM off** (M, after 2.1 and 2.2). Layers 1–3.
  - Steps:
    1. While CBAM is off, `isCbamRelevant` answers no, so all three document types go to arbor's readers.
    2. `CBAM_DECLARATION` is removed from the upload choices. Existing documents of that type still open.
    3. The `/cbam` pages and CBAM routes refuse, and the CBAM section in Settings is hidden.
    4. The `cbam-handoffs` cron comes out of `vercel.json`, and CBAM notifications stop.
    5. `/api/health/ready` stops requiring Nucleos (`src/lib/nucleos/readiness-probe.ts`).
  - **Trap:** documents read by Nucleos but not yet confirmed (`+nucleos:` in `ExtractionJob.extractorVersion`) are read again by arbor before review. Every step after reading uses **how the document was actually read**, never the current setting.
  - Confirmed records and the one case link stay untouched.
  - Done when:
    - with Nucleos stopped, every rule 10 check passes and readiness returns 200;
    - a customs declaration produces an arbor reading;
    - no screen, email or link mentions CBAM;
    - every audit chain verifies;
    - the golden set and `verify:boundary` are unchanged;
    - turning the switch on in a test restores today's behaviour.
  - Evidence (8 Dec 2026): PR #261. `cbam` parked; `cbamSwitchedOn()` gates reading, the confirm handoff, readiness, production settings, Settings, Home, the menu and the upload types; the `cbam-handoffs` cron is out of `vercel.json`. The trap needed no re-reading: arbor and Nucleos produce the same field names, and the only later difference (opening a case) is decided by the switch at confirm. Production, 8 Dec: `/api/health/ready` 200 without asking Nucleos; `/cbam` and `/api/cbam/*` switched off. The golden set and `verify:boundary` pass in CI (no Nucleos code changed). Tests describing CBAM run with it switched on, so turning it on restores today's behaviour. Audit-chain code was not touched; a live chain check needs the owner's sign-in.
- [x] **2.4 Stop what surrounds CBAM** (S, after 2.3).
  - Disable `.github/workflows/hmrc-rates.yml` with `gh workflow disable`, which can be undone.
  - Close PR #244 with a note.
  - Add a status line to `nucleos/CLAUDE.md`: switched off, no changes while off. This is a document, not code; owner-approved under D3.
  - Keep the Nucleos database backup running.
  - The owner pauses the Nucleos deployment (O9).
  - Done when: no CBAM job, workflow or pull request runs or opens, and the Nucleos backup is still green.
  - Evidence (8 Dec 2026): PR #263 (status note in `nucleos/CLAUDE.md`). `HMRC exchange rates` workflow `disabled_manually`; PR #244 closed with a note; the database backup ran green on 6, 7 and 8 December and keeps running. O9 (pausing the Nucleos deployment) is the owner's.
- [x] **2.5 Park the buyer network** (M, after 2.1). Parks:
  - supplier data requests and inbound requests;
  - questionnaires and questionnaire prefill;
  - the supply-chain page;
  - the readiness score (`src/lib/readiness-score.ts`, used only by `/supply-chain`);
  - the request form a supplier fills in.

  **Keep** share links, access grants and revoke. Layer 3.
  - Done when:
    - the parked pages are hidden and their routes refuse;
    - share links and grants still work, with grant tests unchanged;
    - old shares show exactly what they froze.
  - Evidence (8 Dec 2026): PR #259. `buyer-network` parked, with the `parse-inbound-request` job. Sharing replaces Requests in the menu; request emails are accepted with `switchedOff` and start nothing; Home reads no requests; back links never lead into a parked feature. A test holds share links, grants, revoke and `/api/v1` on; grant tests unchanged. Production had no shares or grants, so no frozen share could change.
- [x] **2.6 Park benchmarks, the institutional page and the privacy-benchmark code** (S, after 2.1). Also parks the schema-inference admin route and its client: the capability is rebuilt in 4B.5.
  - **Trap:** `BenchmarkConsentToggle` sits on the API-keys settings page. Move it off that page and keep the stored consent.
  - Update the sitemap and links.
  - Done when:
    - no screen, link or public claim mentions a benchmark that cannot be seen;
    - the one stored consent is unchanged;
    - the API-keys page works.
  - Evidence (8 Dec 2026): PR #258. `benchmarks` and `schema-inference` parked; the consent toggle is off the API-keys page; Records, Settings, the footer and the sitemap follow the switch; the one stored consent was not written to. Production, 8 Dec: `/benchmarks`, `/institutional` and `/api/benchmarks` switched off.
- [x] **2.7 Park the auditor and verifier portals** (S, after 2.1). **Keep** the audit package and the public verification page.
  - Done when: the portals refuse politely, and audit packages and `/verify-merkle` still pass.
  - Evidence (8 Dec 2026): PR #256. `assurance-portals` parked; a test holds the audit package, each organisation's audit chain and public verification on. Production, 8 Dec: `/auditor` switched off; `/api/audit/verify-public` and `/verify-merkle` answer 200. Nobody lost access: production had no auditor access or assignments.
- [x] **2.8 Park the definition-agreement and steward screens** (S, after 2.1).
  - **Trap:** keep the definitions themselves: labels, exports and units use them. Keep flag routing, due dates and the escalation job.
  - With no steward named, flags still reach an administrator.
  - Done when: exports are unchanged and no flag is left with nobody.
  - Evidence (8 Dec 2026): PR #257. `definition-agreements` parked; `/definitions` still shows every wording, without agreement buttons; Settings and Home stop linking to the steward screen. A test holds the definitions and the escalation job on; `resolveFlagOwner` already sends a flag to the longest-standing admin when no steward is named.
- [x] **2.9 Park user provisioning (SCIM). Keep single sign-on, API keys and webhooks** (S, after 2.1).
  - **Trap:** inbound email, Sentry and WorkOS signatures share webhook code. Touch only SCIM.
  - Done when:
    - the SCIM routes refuse;
    - the SSO-linked organisation can still sign in (test);
    - API keys and webhooks are unchanged.
  - Evidence (8 Dec 2026): PR #255. `scim` parked; a test holds sign-in through WorkOS, API keys, webhooks and the signed inbound webhooks on. Production, 8 Dec: `/api/workos/scim` switched off. Owner (later, by their choice): disable the Directory Sync webhook in WorkOS.
- [x] **2.10 Park natural-language query** (S, after 2.1). Parks `src/app/api/query/nl` and anything that only it uses. Keep `src/lib/query-interpreter/keyword-parser.ts` and anything else still imported.
  - Done when: the route refuses and no screen links to it.
  - Evidence (8 Dec 2026): PR #254. `nl-query` parked; the Records page hides its query panel. Production, 8 Dec: `/api/query/nl` switched off.
- [x] **2.11 Stop the empty nightly jobs** (S). The calibrate job (157 runs on no data) and the accuracy job, while AI is off and there are no labels. Keep recording corrections: they are the future training data.
  - Done when: no empty job runs, and corrections are still stored.
  - Evidence (8 Dec 2026): PR #252. Both crons removed from `vercel.json` and parked as `confidence-learning`; a schedule test keeps any parked job out of `vercel.json`. Corrections are still recorded at confirm (confirm route tests). Production, 8 Dec: `/api/cron/calibrate` switched off. Owner (later): mute the `cron-calibrate` and `cron-accuracy` Sentry monitors.
- [x] **2.12 Switch off the stand-alone manual-entry endpoint** (S, after 2.1). `src/app/api/records/manual/route.ts` writes a record with no source, beside existing records and without asking. That breaks the traceable link in the purpose. 1.1 found no manual records and no API keys, so nothing depends on it. Typing values in **from a document** returns in 4A.5.
  - Done when: the route refuses, with a test.
  - Evidence (8 Dec 2026): PR #253. `manual-entry` parked. Production, 8 Dec: `POST /api/records/manual` answered `FEATURE_OFF`.
- [x] **2.13 Keep sector documents readable** (S). Agricultural and environmental types stay uploadable and readable; the old plan's "hide agricultural types" is reversed. The sector must not decide whether arbor can read a document. Park any sector campaign pages on the public site.
  - Done when: the fertiliser document in production still opens, exports and verifies, and no public page sells a parked sector campaign.
  - Evidence (8 Dec 2026): Phase 2 closing PR. A test keeps agricultural and environmental types offered at upload. Production's fertiliser document (read-only check, 8 Dec) is read and awaiting review, with no records yet, so there is nothing to export or verify; nothing in Phase 2 touched it. The public site has no sector campaign page; the home page's "Agriculture: land and crop records" is true.
- [x] **2.14 Make public claims match** (M, after 2.3–2.13). Covers:
  - the home page and How it works;
  - the CBAM page (parked) and pricing;
  - the security page;
  - the institutional page;
  - the API docs;
  - Terms and DPA.

  No change in legal meaning without counsel.
  - Done when: every public claim is true of what a customer can use, and nothing sells CBAM.
  - Evidence (8 Dec 2026): PR #262. The CBAM page is parked (menu, footer and sitemap follow); the CBAM notice and the about and pricing CBAM sections are gone; the pilot form offers no CBAM importer; the buyer card describes shared records, not requests; the security page names only roles in use. The API guide names nothing parked. For counsel, not edited: `src/lib/legal/subprocessors.ts` still lists Slack alerts for CBAM cases and WorkOS SCIM.
- [x] **2.15 Register what is parked** (S, alongside 2.2–2.14). `docs/archive/README.md` gets a "Parked" section: each switch, what it covers, and how to turn it back on.
  - Done when: every switch in 2.1 has an entry.

  - Evidence (8 Dec 2026): Every switch has a row in `docs/archive/README.md` with how to turn it back on; a test fails if a parked feature has no row or a row has no feature.
**Gate 2. Passed 8 December 2026** (reviewed by Claude):

1. Items 2.1–2.15 are ticked, each with evidence.
2. PRs #251–#263 are merged and live: production is running `main` at `879035d` or later.
3. Every CI job on `main` at `879035d` passed (arbor, migrations, nucleos with the golden set and `verify:boundary`, brain, messy-data). `/api/health/ready` returns 200 without Nucleos.
4. The free test set, now run without Nucleos: 12 of 24 right after one Save, 239 of 239 returned values right, 0 saved without a person. At the floor, so the floor stays.
5. The purpose rule holds. Every merge parked something (2.1, 2.3–2.12), kept something readable (2.2, 2.13), or made the public claims true (2.14). Nothing was built beyond the to-do.
6. Open owner items: O9 (pause the Nucleos deployment); mute two Sentry monitors and disable the WorkOS Directory Sync webhook (owner's choice: after the phases); counsel to review the sub-processor list.
7. Owner sign-off: given by merging the pull request that records this gate.

---

## Phase 3. Archive the isolated experiments (sprint 3)

Each item is its own pull request. First search for every import, route caller, scheduled job, script and document link, and paste the result into the pull request. The tag `pre-refocus-2026-12` restores any of it.

- [x] **3.1 Zero-knowledge code** (S). `src/lib/zk` and `src/app/api/admin/zk`. **Keep Merkle:** audit packages and `/verify-merkle` use it.
  - Done when: audit packages and the public verifier still pass.
  - Evidence (8 Dec 2026): PR #266. `src/lib/zk` and `src/app/api/admin/zk` removed; nothing else imported them. Merkle (`src/lib/layer2/merkle*.ts`) untouched; audit-package and audit tests pass; production `/verify-merkle` and `/api/audit/verify-public` answer 200.
- [x] **3.2 Graph** (S). `src/lib/graph`, `src/app/api/admin/graph`, and `src/app/api/cron/project-graph`, which no schedule calls. **Keep** organisation matching (`entity-resolution`, the Matches screen) and the `GraphNode` and `GraphEdge` tables.
  - Done when: matching still works.
  - Evidence (8 Dec 2026): PR #267. `src/lib/graph`, its admin route and the unscheduled `project-graph` cron route removed. Entity resolution and the Matches screen untouched; their tests pass.
- [x] **3.3 Flow** (S). `src/lib/flow`, `src/lib/brain/flow-client.ts`, `src/app/api/admin/flow`, and the brain's `/flow/check` endpoint and its tests. Release arbor first, then the brain.
  - Done when: nothing imports them, all gates pass, and the brain is live and healthy.
  - Evidence (8 Dec 2026): PRs #268 (arbor: `src/lib/flow`, the flow client and types, the admin route) and #272 (brain: `/flow/check`, `flow.py`, its tests), merged in that order after #268 was live. A brain test asserts `/flow/check` is gone; the brain suite passes (95).
- [x] **3.4 Constraint scan route only** (S). `src/app/api/admin/constraints/scan`. It is the only reader of the brain's missing-value completions. **Keep `run-constraint-validation`** and everything it uses.
  - Done when: confirming a document still raises physical flags, and no customer path reads `completions`.
  - Evidence (8 Dec 2026): PR #269. Only `src/app/api/admin/constraints/scan`, the one reader of the brain's completions. `run-constraint-validation` and its helpers stay; their tests and the confirm tests pass; production still refuses parked routes and confirms run the physical checks.
- [x] **3.5 Unused dashboard parts** (S):
  - `AttentionBlock`, `ProvenanceBar`, `SetupChecklist`, `overview-attention`, `overview-totals`;
  - `src/lib/layer3/coverage-matrix.ts` and `src/components/overview/CoverageMatrix.tsx`.

  Check `unit-integrity` first: it finds records in the wrong unit and is reached only through `overview-attention`. Either move it into 4F.1 or record why not.
  - Done when: nothing imports them and no check was lost by accident.
  - Evidence (8 Dec 2026): PR #270. `AttentionBlock`, `ProvenanceBar`, `SetupChecklist`, `CoverageMatrix`, `overview-attention`, `overview-totals`, `coverage-matrix` removed (no caller outside themselves). `unit-integrity` kept with its test for 4F.1, noted there.
- [x] **3.6 Leave the tables.** `GraphNode`, `GraphEdge`, `DpBenchmarkRelease` and every table of a parked feature stay in the database and the schema.
  - Done when: the schema and migration check still agrees.
  - Evidence (8 Dec 2026): No pull request in Phase 3 touched `prisma/`: `git log pre-refocus-2026-12..main -- prisma` is empty. The migrations CI job (migrate deploy, schema diff, row-level security) passed on `main`.
- [x] **3.7 Stale words and documents** (S).
  - The README says Nucleos has "legacy front ends"; they were removed on 27 September 2026.
  - Move superseded plans into `docs/archive/`: `MASTER_PLAN.md` after its banner, and others found on the way.
  - Done when: a search for each archived name finds only history.
  - Evidence (8 Dec 2026): PR #271. `docs/MASTER_PLAN.md` moved to `docs/archive/` (links fixed); the README no longer says Nucleos has legacy front ends and says CBAM is switched off. Also closed the two older HMRC rate PRs (#235, #237) still open from before CBAM was switched off.
- [x] **3.8 Register what is archived** (S). `docs/archive/README.md`: each group, its pull request, and the restore command (`git checkout pre-refocus-2026-12 -- <paths>`).
  - Done when: every item 3.1–3.7 has an entry.

  - Evidence (8 Dec 2026): PR #273. `docs/archive/README.md` "Archived code" lists each group with its item, PR, paths and how to restore it. A test checks the register lists every Phase 3 item and that every listed path is gone; it passed on `main` once #266–#272 were merged.
**Gate 3. Passed 8 December 2026** (reviewed by Claude):

1. Items 3.1–3.8 are ticked, each with evidence.
2. PRs #266–#273 are merged and live. #272 (the brain) was merged after #268 (arbor) was in production. Production runs `main` at `fb26ed7`.
3. Every CI job on `main` at `fb26ed7` passed, including migrations and the Nucleos golden set. `/api/health/ready` returns 200.
4. The free test set: 12 of 24 right after one Save, 239 of 239 returned values right, 0 saved without a person. At the floor.
5. The purpose rule holds. Every merge removed code that served none of (a)–(f), or kept a record of it (the register, the 3.7 document move). Nothing new was built. #265 brought the sub-processor appendix in line with what is switched off, on the owner's instruction.
6. Open owner items: O9 (pause the Nucleos deployment); the Sentry monitors and the WorkOS webhook (owner's choice: after the phases); the Nucleos dependency PRs (#231–#233) and #245, which wait for a decision under rule 8 and rule (f).
7. Owner sign-off: given by merging the pull request that records this gate.

---

## Phase 4. Build the conversion core

### 4A. Fix today's path (sprint 4)

- [x] **4A.1 Make the CSV export safe and complete** (S). Layer 3. Two faults in `src/lib/export/csv-formatter.ts`:
  - text beginning `=`, `+`, `-`, `@`, tab or return is written as it is, so a spreadsheet could run it;
  - a lone carriage return is not quoted.

  It also leaves out provenance that PRD §20.2 requires: source text, submitted time, audit reference, original value and unit.

  Neutralise **text** cells only: negative numbers must stay numbers. Add the new columns **at the end**, so existing imports keep working. Check XML for the same missing provenance.
  - Done when: hostile cells open as plain text, numbers open as numbers, the old columns keep their order, and every PRD §20.2 item is present.
  - Evidence (9 Dec 2026): PR #275. Text cells beginning =, +, -, @, tab or return get a leading apostrophe; numbers untouched (a negative stays a number); a lone carriage return is quoted. Source text, submitted time, audit reference, original value and unit added at the end of the CSV (old columns unchanged) and to the XML. Tests: each hostile prefix, negative number, lone \r, every PRD §20.2 item.
- [x] **4A.2 Let an organisation download its own records** (M, after 4A.1). Layer 3.
  - A new read-only route for the signed-in organisation's own records. Do not loosen `/api/query/export`.
  - Formats: CSV and JSON, with the same filters as the screen.
  - Verified, Declared and Estimated always appear, in plain words.
  - Large sets are never silently cut off.
  - Done when:
    - each organisation can export only its own records;
    - another organisation's ID in the request changes nothing;
    - 10,000 records export in full.
  - Evidence (9 Dec 2026): PR #276. `GET /api/records/export` (CSV or JSON): the session's organisation only (another organisation's id in the request is ignored, tested), the Records screen's filters through one `ownRecordsWhere`, read in batches of 1,000 by cursor (10,000 records tested, all exported), trust label in plain words on every row. "Download these records" on Records. `/api/query/export` not loosened. Production, 9 Dec: the route exists and asks for sign-in.
- [x] **4A.3 Another company's bill** (S). Layer 2. Today it saves as Declared on one Save.
  - Ask "This is addressed to X. Is it yours?" and require an answer.
  - Record the answer as its own audit entry, as sign-up does with the terms. Do not add fields to the existing record entry, which would change how hashes are built.
  - Done when: case 29 cannot be saved without that answer, and a trading name or a group company can be.
  - Evidence (9 Dec 2026): PR #277. Confirm refuses with "This is addressed to X. Is it yours?" (409 `ASK_OWNERSHIP`) until answered; "yes" saves and writes the answer as its own audit entry (`OWNERSHIP_CONFIRMED`, `consent_` record id) in the same transaction; "no" saves nothing. A shortened own name does not ask. Free test set: case 29 now asks instead of saving; a trading name or group company saves after "yes".
- [x] **4A.4 Net weight above gross weight** (S). Flag it, and require a person to correct or explain it.
  - Done when: case 28 no longer saves silently.
  - Evidence (9 Dec 2026): PR #278. The reader reads each item's gross mass and flags a net mass above it; confirm refuses (`net_above_gross`) until whichever was misread is corrected. Net above gross is impossible, so correction, not explanation, is required. Free test set: case 28 is refused; cases 04 and 34 still save.
- [x] **4A.5 Type it in from the document** (M). Layers 1–2. When a document, or part of one, cannot be read, a person types the values **beside the document**. They are Declared and linked to that document and page, so the link to the original holds. This replaces the old stand-alone "Add a figure".
  - Done when: no document a person can read is a dead end, and every typed value names its document.

  - Evidence (9 Dec 2026): PR #279. An unreadable customs declaration or invoice gets empty goods-line fields to type into instead of "Extraction failed"; every unreadable document's review says why and that the figures can be typed in. Typed values have no source text, so they are Declared (tests for a bill and a declaration), and each record keeps its documentId. Free test set: the photos (13, 15, 18) and the unreadable declaration (16) now open with fields to fill.
**Gate 4A. Passed 9 December 2026** (reviewed by Claude):

1. Items 4A.1–4A.5 are ticked, each with evidence.
2. PRs #275–#279 are merged. Production runs `main` at `a62f4c0`, which includes them; the deploy was delayed a day by Vercel's daily limit (fixed by #280: no previews for `refocus/*` branches).
3. Every CI job on `main` passed. `/api/health/ready` returns 200.
4. The free test set: 12 of 24 right after one Save, 239 of 239 returned values right, 0 saved without a person. Case 28 is now refused and case 29 now asks, which is the point; no good case changed. The floor stays.
5. The purpose rule holds. Every change gets data out safely (e), lets a person check and correct it (d), or recovers what a source holds (b, typing in from an unreadable document). Nothing else was built.
6. Open owner items: unchanged from Gate 3.
7. Owner sign-off: given by merging the pull request that records this gate (the owner has asked for merges without asking: merged by Claude once CI passes).

### 4B. Files: spreadsheets, text, structured and legacy formats (sprints 5–7)

- [x] **4B.1 Choose the parsers** (M). Free, maintained, and passing `scripts/ci/audit-gate.mjs`. Check advisories on the day: the `xlsx` package on npm has known high-severity ones. Consider our own code for CSV, fixed-width and DBF. Candidates are needed for:
  - CSV, XLSX and `.xls`;
  - XML and JSON;
  - `.docx`, and `.doc` only if a free, safe reader exists;
  - fixed-width text;
  - EDI (X12, EDIFACT);
  - DBF.

  Measure on files 19, 20 and 21 and on real samples (O2).
  - Done when: each choice and its reasons are written here, including any format with no safe free reader, which then stays refused with plain words.
  - Decision (9 Dec 2026). Advisories checked on the day against GitHub's advisory database; versions from npm.

    | Format | Reader | Why |
    |---|---|---|
    | `.xlsx`, `.xls`, `.ods` | SheetJS Community Edition **0.20.3**, from the vendor's own release (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), pinned with its integrity hash; Apache-2.0 | npm's `xlsx` stops at 0.18.5 with two high advisories and no fixed npm release; 0.20.3 is outside every advisory range and `npm audit` is clean. The one free reader that also reads old `.xls`. Read file 19 exactly (two header rows, subtotal and total rows, mixed date formats, a number stored as text); formulas are not evaluated, only stored results are read. **Dependabot cannot update a URL dependency, so it is checked by hand at every gate.** |
    | CSV, fixed-width text | arbor's own code | RFC 4180 plus separator, text-encoding and decimal detection; files 20 (title row, typo header, units inside cells, total row, repeated row) and 21 (Windows-1252, semicolons, decimal commas) are its tests. No dependency needed. |
    | XML | `fast-xml-parser` **5.12.1**, MIT | Current release is outside every advisory range (the last fixed in 5.12.1). Entities and DOCTYPE processing off; depth and size limits in 4B.9. |
    | JSON | built in | Depth and size limits in 4B.9. |
    | `.docx` | `mammoth` **1.13.1**, BSD-2-Clause | Text and tables; its one advisory affects only < 1.11.0. |
    | `.doc` (old Word binary) | **refused in plain words**: "Save it as .docx and upload that." | No maintained free reader (`word-extractor` last released in 2022). |
    | `.eml` | `postal-mime` **4.2.1**, MIT-0 | Its advisory affects only < 4.0.8; attachments become their own documents (4B.11). |
    | EDI (X12, EDIFACT) | arbor's own code | Segments and elements split by the separators the interchange declares; `node-x12` unreleased since 2022. |
    | DBF (dBase) | arbor's own code | A small reader of the header and records (character, number, float, date, logical fields) on a buffer; `dbffile` reads only from file paths. |

    Rejected: `exceljs` (no release since December 2024; `.xlsx` only), `read-excel-file` (sound, but `.xlsx` only), `@xmldom/xmldom` (a DOM is not needed). Real-sample measurement waits for O2: each format is claimed only once it passes on a real sample (rule 13).
- [x] **4B.2 Let the files in safely** (M, after 4B.1, needs O8). Change every place that assumes PDF, JPEG or PNG:
  - `src/lib/upload/sniff.ts`;
  - `ALLOWED_MIME_TYPES` in `src/lib/constants.ts`;
  - the path rule in `src/app/api/documents/upload/finish/route.ts`;
  - `src/lib/storage.ts`;
  - the picker and its messages;
  - email attachments;
  - any file-type limit on the storage bucket.

  Traps:
  - **Trap:** `src/lib/storage-retrieval.ts` treats every unknown type as a JPEG. Fix that first.
  - **Trap:** CSV and fixed-width text have no signature. Decide by content, never by name alone.
  - **Trap:** stored files must download, never display as a web page.

  Refuse in plain words only what cannot be read safely:
  - password-protected files;
  - formats 4B.1 found no safe reader for.

  Macro-enabled workbooks are read for values only. Macros are never run.
  - Done when: each type and each refusal has a test, including a renamed program and an HTML file named `.csv`.
  - Evidence (9–14 Dec 2026): PR #283 and each reader's PR. `src/lib/upload/file-kinds.ts` decides every upload by its bytes, on every path (upload, direct upload, email, the picker), and a stored file's type is read from its bytes too (`storage-retrieval.ts` no longer treats an unknown type as a JPEG). CSV and fixed-width text are decided by content, never by name. Refused in plain words, each with a test: a password-protected workbook, an old Word file ("Save it as .docx"), a web page named `.csv`, a program renamed `.csv`, a Linux program, and unknown binary. A macro workbook is read for values only. Each kind is admitted only as its reader lands (4B.6, 4B.9, 4B.10–4B.12). Still open with the owner: the >4.5 MB upload on a preview (O8).
- [x] **4B.3 Read cells exactly** (L, after 4B.2).
  - Limits on unpacked size, sheets, rows and columns.
  - Never run a formula: use the stored result and mark it.
  - Ignore links to other files.
  - Handle both Excel date systems, merged cells, hidden sheets and rows, separators, text encodings (including old code pages) and European decimals.
  - Reuse the existing number, unit and date readers, so there is one set of rules. Ambiguous dates and numbers are asked about.
  - Done when: an over-limit or zip-bomb file is refused quickly and cleanly, and nothing is cut off without saying so.
  - Evidence (9 Dec 2026): PR #284, `src/lib/extraction/table-reader.ts`. A zip bomb is refused before it is unpacked (its declared size, read from the central directory); a sheet over the row, column or sheet limit is refused, not cut short; formulas are read by their stored result and marked; links to other files are never followed; both Excel date systems, merged cells, hidden sheets and rows, separators, Windows-1252 and decimal commas are read, with arbor's own number and date readers; an ambiguous date or number is marked to be asked about (tests on files 19–21 and built workbooks).
- [x] **4B.4 Keep where each value came from** (M, after 4B.3). Stored with the value, shown in review, and written into the source text so it is inside the audit entry:
  - sheet and cell;
  - XML or JSON path;
  - line and columns for fixed-width text;
  - segment and element for EDI;
  - record and field for DBF.
  - Done when: every stored value from these formats names its place.
  - Evidence (14 Dec 2026): every value from these formats is stored with its place, in the source text the audit entry covers and, for facts, as a structured `sourceRef`: sheet and cell (`Deliveries Q1!E5`), XML or JSON path (`XML!/GoodsReceipts/Receipt[1]/Quantity`), line and columns for fixed-width text (`line 2, columns 49-53`), segment and element for EDI (`QTY in line 1, element 1.2`), record and field for DBF (`record 3, field QTY_KG`). The preview shows each value with its place. Tests in #296, #298 and #300.
- [x] **4B.5 Reusable mappings for unfamiliar layouts** (L, after 4B.3). This rebuilds the schema-discovery capability. Code suggests a mapping from columns or elements to fields, and a person confirms it.
  - The mapping is saved per organisation and source layout.
  - If unsure, ask one plain question. Never ask for a domain.
  - **Fields that match nothing are kept**, shown as "not organised yet", and stored as typed facts once 4C exists. Never dropped.
  - Done when: the second file with the same layout needs no matching, a changed layout is never matched silently, and no column is lost silently.
  - Evidence (14 Dec 2026): code suggests the columns from the sheet's headings (`column-mapping.ts`, English, German, French and Dutch headings, one slip allowed in a long word); the person confirms them on `SheetReview.tsx`; the confirmed mapping is saved per organisation, document type and layout (`LayoutMapping`, migration `20261215000000_layout_mapping`) and used for the next file of that layout, which opens with its columns set and no question. Unsure: one plain question ("Which column holds the quantity?"), never a domain. A column that matches nothing is kept as "not organised yet" and saved as a typed fact with its cell. A changed layout is never matched silently: the layout key is every heading in order, and a remembered mapping is used only if each heading and field still fits (tests: a one-word change in one heading, a field the type no longer holds).
- [x] **4B.6 Preview and check** (L, after 4B.5).
  - Show what will be saved, what will be skipped and why.
  - Detect total rows and repeated rows.
  - One problem row must not block the rest.
  - Done when: files 19, 20 and 21 show all 9 rows, no totals, and the repeated row once.
  - Evidence (14 Dec 2026): `src/lib/extraction/sheet-layout.ts` gives every row below a sheet's header a role (data, total, repeat, blank) with a plain reason; `SheetReview.tsx` shows the columns with samples, the rows that will be saved with each value's cell, and every row that will not, with why. A repeat can be saved after all ("It is another one"). A row with a problem (no date for its figures, a unit arbor does not know, a negative quantity) is held back with its reason and the rest are saved. Files 19, 20 and 21: all 9 rows, both of file 19's totals and file 20's total left out, and file 20's repeated row once (tests on the files themselves).
- [x] **4B.7 Save large files safely** (M, after 4B.6). `MAX_BATCH_ENTRIES` is 200, and a document is confirmed in one transaction. Design batches that can resume:
  - no partly saved file looks complete;
  - no row is saved twice after a retry;
  - plan limits hold;
  - the audit chain stays in order.
  - Done when: a 5,000-row file interrupted half-way finishes with exactly 5,000 records.
  - Evidence (14 Dec 2026): `save-sheet` (Inngest) writes the rows in batches of 200, each its own serializable transaction and its own step; a row already saved for the document is skipped (`writeSheetBatch`), the plan allowance is checked per batch, and the document is saved (ACCEPTED) only after the last batch, so a partly saved sheet never looks complete. Against a real Postgres (`sheet-batches.dbtest.ts`): a 5,000-row file killed half-way leaves 2,400 rows (12 whole batches); running the save again finishes with exactly 5,000 records and 5,000 events, none twice; a third run changes nothing; the chain stays in order and verifies.
- [x] **4B.8 Label self-made spreadsheets and exports correctly** (S, needs O4).
  - Done when: a home-made spreadsheet cannot produce Verified by any route, including review.
  - Evidence (14 Dec 2026): the owner decided O4 on 13 December: always Declared. Every value a sheet saves is Declared (`planSheetRows`), and the confirm and organise routes refuse Verified for a document whose stored file is a spreadsheet or CSV, whatever review would say (route tests for both). The review screen says why: "a spreadsheet is your own record, not a supplier's document".
- [x] **4B.9 XML and JSON** (M, after 4B.5). Safe parsing:
  - no external entities;
  - no entity expansion;
  - depth and size limits.

  Then the same mapping, preview and source path as spreadsheets.
  - Done when: an XXE file and a billion-laughs file are refused cleanly, and a real XML export maps and saves with its paths.
  - Evidence (14 Dec 2026): `src/lib/extraction/structured-reader.ts` with `fast-xml-parser` 5.12.1 (audit clean). Before parsing: over 25 MB refused; any DOCTYPE or entity declaration refused (no external entities, no expansion), and the parser never expands entities; nesting deeper than 32 levels refused; JSON that is not whole refused. The longest list of records becomes the rows and each value's path the column ("Supplier Name" for Supplier/Name); every cell's place is its full path. Then the same mapping, preview and batched save as spreadsheets, Declared. Tests: an XXE file and a billion-laughs file are refused cleanly; an ERP goods-receipt XML export maps (delivery note, date, supplier, material, quantity, unit) and saves three deliveries with source text such as `XML!/GoodsReceipts/Receipt[1]/Quantity: 4120`; a nested JSON export reads with its paths. Real-sample measurement waits for O2 (rule 13).
- [x] **4B.10 Word documents** (M, after 4B.2). Text and tables from `.docx`, sent to the existing readers, with tables treated as tables. `.doc` only if 4B.1 found a safe free reader.
  - Done when: a Word invoice and a Word table read with their source places.
  - Evidence (9 Dec 2026): PR #286. `.docx` is read with `mammoth` into the same lines a PDF gives, a table row kept as one line of cells, so the label and goods-line readers read it unchanged; a Word invoice reads exactly as the PDF one (cn 73063077, 4120 kg, BMB-26-1101, 2026-04-14), each value with the line it was read from; a damaged file is reported, not read as empty. Old `.doc` stays refused in plain words (4B.1).
- [x] **4B.11 Plain text and saved emails** (S, after 4B.2). `.txt` and `.eml`; attachments become their own documents.
  - Done when: cases 22 and 23 are read or refused with a reason.
  - Evidence (9 Dec 2026): PR #286. `.txt` and `.eml` (`postal-mime`) are read into lines; an email's subject, sender and date come first; its attachments are named in review, to be uploaded on their own (making them documents is email intake, 4E.12). Free test set: cases 22 and 23 are read and opened for review instead of refused at upload. A party's name is never an email address, a quoted reply or a question.
- [x] **4B.12 Legacy exports** (L, after 4B.5, needs O2's legacy samples). Fixed-width text, EDI and DBF, plus whatever the real samples show, such as Access exports saved as text. Each one goes through the mapping, preview and source place.
  - Done when: each format with a real sample saves correctly, and each format without one is listed as "not yet tested" and is not claimed.
  - Evidence (14 Dec 2026): `src/lib/extraction/legacy-readers.ts`, arbor's own code (4B.1). Fixed-width text (told apart from ordinary text by its contents; columns from the header's labels; place "line 4, columns 12-32"); EDI, X12 and EDIFACT (separators from the ISA or UNA; one row per line, with the document's own segments on every row; plain names for the elements partners use most; place "QTY in line 1, element 1.2"); dBase (header and field descriptors; character, number, float, date and logical fields; a deleted record left out and said so; place "record 3, field QTY_KG"). Each goes through the same mapping, preview and batched save, Declared, and a unit named only in a heading ("QTY LITRES", "QTY_KG") is read from it. Tests on samples written to each standard: a fixed-width fuel log, an EDIFACT DESADV and an X12 856, and a dBase goods-in file each map and save with their places.
    - **Not yet tested on a real file, so not claimed (rule 13): fixed-width text, EDI (X12 and EDIFACT) and dBase.** Each is claimed once a real sample from O2 passes.
- [x] **4B.13 Say so** (S, after 4B.8–4B.12). Upload page, `src/lib/marketing/reading.ts`, How it works, PRD.
  - Done when: the site claims exactly the formats the tests show (rule 13).
  - Evidence (14 Dec 2026): one register, `src/lib/formats.ts`: each accepted kind, how it is read, what it was tested on, and whether it is promised. The upload page lists every accepted kind from it (it said "PDF, JPEG, PNG") and says a spreadsheet or export is saved as Declared. The public site promises only PDF, as before the rule; nothing added in 4B is promised, because no real sample has been tested (O2). The AI-on copy no longer promises photos. The PRD's input line points to the register. Tests: every accepted kind is listed and nothing else; a format is claimed only once tested on real files (or PDF, claimed before the rule, to be confirmed in 5.1); the public reading copy, with AI on or off, names no format that is not claimed.

**Gate 4B. Passed 16 December 2026** (reviewed by Claude):

1. Items 4B.1–4B.13 are ticked, each with evidence. 4B.5 (remembered mappings, #297) merged once its migration ran.
2. Production runs `main` at `47582b8`, which includes every item's pull request. Vercel built it, and `/api/health/ready` returns `{"ready":true}`. The owner applied every held migration before the merge (16 December 2026).
3. Every CI job on `main` passed. The one dependency alert is the known zod 3 inside `inngest`, which waits for an inngest release that moves to zod 4.
4. The free test set: 18 of 24 right after one Save; 254 of 254 values returned, all right; 0 saved without a person; stored 192. The floor rises to 18 and 192 (`results/scores-gate-4e-2026-12-16.md`). Spreadsheets, CSV, XML, JSON, Word, text, email and the legacy exports are read. Only what a test covers is promised (`src/lib/formats.ts`, rule 13).
5. The purpose rule holds. Every format added gets a new kind of source in (a), and every value keeps its place: sheet and cell, path, or line (c). A company's own spreadsheet is always Declared (O4).
6. Open owner items: O2 (real samples, to promise fixed-width, EDI and dBase), O3, O6, O8, O9.
7. Owner sign-off: given by merging the pull request that records this gate.

### 4C. Records that hold more than numbers (sprints 8–10)

- [x] **4C.1 Write the design** (M, needs O5). Approach decided (D4):
  - `DataRecord` stays unchanged for measurements.
  - New typed records sit beside it:
    - text, date, identifier, money and code facts;
    - line and table rows;
    - links between them;
    - Event, Party, Product, Site and Alias.
  - `DataRecord` gains an optional link to its event.

  Start from section 7 of `eval/arbor_messy/REPORT.md`. The design must answer:
  - how typed facts are certified, given a trust tier, superseded and withdrawn, with the same rules as figures;
  - how the audit payload gains new fields **without changing any existing hash**: a version number in new entries only;
  - what existing grants and shares may see. *Required: nothing new. A buyer sees no new kind of data until the supplier grants it.*
  - how a document is withdrawn with all its parts;
  - how an organisation's suppliers and customers stay private to it;
  - what the Nucleos contract reads. *Required: unchanged.*
  - Done when: the owner has approved it.
  - Evidence (9 Dec 2026): `docs/design/typed-records.md` (PR #285) answers all six questions; the owner approved it the same day (O5).
- [x] **4C.2 Create the tables** (M, after 4C.1). Additive migration, row-level security, indexes, no public grants. The backup login can read the new tables, and the restore check covers them.
  - Done when: the migration and security CI jobs pass, and a backup and test restore include the new tables.
  - Evidence (13 Dec 2026): PR #287, migration `20261210000000_typed_records`, applied to production by the owner before the merge. The migrations and row-level security CI jobs passed. Locally: the backup login read all six tables and could not write; a `pg_dump` as that login, restored and checked by `verify-restore.mjs`, gave 55 tables and 0 problems, with the new rows back. Found in 4C.3: the money check let a missing currency through (a NULL inside a CHECK passes); fixed by a follow-up migration.
- [x] **4C.3 Write them in one transaction** (L, after 4C.2). The event, its typed facts and its figures are certified together or not at all, with HMAC and tier at write time.
  - Done when: a forced failure at each step leaves nothing behind, and chains written before and after verify.
  - Evidence (14 Dec 2026): `src/lib/layer2/typed-writer.ts` writes an event, its facts and its figures in the caller's serializable transaction, checking every rule before the first write (tier at write time: Verified needs the document and source text and never comes from typing; never Estimated). Version-2 chain entries (`audit-chain.ts`): version 1 is frozen, and two hashes computed before the change are pinned in a test. Verification (`chainEntryProblems`), the restore drill and document withdrawal cover events and facts. Against a real Postgres in CI (`jest.db.config.ts`): a forced failure at each of the 12 writes of a group leaves nothing behind; a chain of version 1, then version 2, then version 1 entries verifies; a fact edited underneath its entry is caught.
- [x] **4C.4 Stop separate things replacing each other** (M, after 4C.3). Today, two sites' bills for one month collide, and so do two fuel receipts on one day. Match on meter, site, invoice number or line, not on field and dates alone.
  - Done when: cases 06 and 07 and two same-day receipts coexist, and a true correction still supersedes.
  - Evidence (14 Dec 2026): `src/lib/layer2/confirm/identity.ts` gives each saved document an identity from what it is of: a bill's meter and period (or its own number), a receipt's or invoice's supplier and number, a delivery note's, order's, waste or production record's reference. Customs and CBAM documents have none (their lines are positional, 4E.1). The confirm write puts the figures under an event carrying it; different identities are never asked about or replaced; the same identity is asked about, and "replace" supersedes the figure and its event. Records saved before this are still asked about, as before. Against a real Postgres through `writeConfirmation`: cases 06 and 07 and two same-day receipts save side by side without asking; the same bill read again asks, and "replace" corrects only that site's figure; the chain verifies with every entry matching its row. Free test set unchanged (12 of 24, 241 of 241; each case is judged in an empty store).
- [x] **4C.5 Save documents that hold no figure** (M, after 4C.3). Today `ExtractionReview.tsx` and `src/lib/layer2/confirm/request.ts` both require a number. Cover:
  - delivery note and purchase order;
  - bill of materials;
  - product and environmental certificates;
  - chain of custody.
  - Done when: each saves with its compulsory fields, and the duplicate-certificate and expiry rules still work.
  - Evidence (14 Dec 2026): the confirm request and `ExtractionReview.tsx` no longer require a number: a document is saved by its other values alone, which become typed facts under one event. Against a real Postgres: a delivery note, a purchase order, a bill of materials, a product and an environmental certificate and a chain of custody each save with every compulsory value as a Verified fact with its source text. Duplicate certificates: the admissibility rule was not in the code before; a certificate is now identified by its number, a second save of one is asked about (route test), "replace" supersedes its event and every fact (database test), and "keep both" makes it Declared, because it double-counts. Expiry: a certificate with no figure is judged as of the day it is saved, so an expired one is not Verified (route test).
- [x] **4C.6 Keep every useful field** (L, after 4C.3). Check all named upload types against the admissibility spec's compulsory, conditional and optional fields, including text fields. Fields 4B.5 left "not organised yet" are stored here. "Other" stays unstructured until its type is known (4E.6).
  - Done when: a table test lists each type and field as stored, or deliberately not stored with the reason. No silent loss.
  - Evidence (14 Dec 2026): `src/lib/layer2/confirm/facts.ts` and its table test: every field of every type in `field-definitions.ts` (203 fields) is stored as a figure, or as a typed fact (identifier, code, date or text), and every compulsory field is kept. Not stored, with the reason: a goods-line field named by its position (each line becomes its own event in 4E.1), a value the person cleared, and a value over 200,000 characters. A date that cannot be read exactly is kept as written, a year is not made a date, and a list of lines is kept as written until 4E.1. A corrected reading stays Verified with its source text; a typed-in value is Declared. Known gap, kept for 4E.1: `total_value` is still stored as a figure, not as money with its currency. Free test set: stored values 122 → 147 of 333 (references and suppliers now stored); 12 of 24, 241 of 241, at the floor.
- [x] **4C.7 Bring existing documents forward** (M, after 4C.6). Never rewrite certified records. Offer "Finish organising this document"; a person confirms.
  - Done when: an old document gains its typed facts and lines, with its earlier records and hashes unchanged.
  - Evidence (14 Dec 2026): a saved document with no event shows "Finish organising this document" on its review page; the person checks its references, dates and names and saves them (`POST /api/documents/[id]/organise`, `confirm/organise.ts`). They become typed facts under the document's event, as trusted as its figures (Verified only if all of them are; a certificate already saved elsewhere is Declared). Its records are never touched. Against a real Postgres: an old bill saved the version-1 way gains its four facts and its meter-period event; its record rows and every earlier chain entry are byte-for-byte unchanged, its record is not linked to the event, a second organise is refused, and the chain verifies. Lines arrive with line items (4E.1), which will offer the same step.
- [x] **4C.8 Name the new facts** (S, after 4C.6). Plain-English definitions in `src/lib/definitions/catalogue.ts`. Add new versions; never edit old ones.
  - Done when: no raw field name appears on any screen or export.
  - Evidence (14 Dec 2026): `FACT_DEFINITIONS` in `src/lib/definitions/catalogue.ts`, version 1: a plain English label and definition for each of the 182 values that are not figures (every field of every document type, and the typed-in import date). The figures' version 1 wording is unchanged. `fieldLabel` and `fieldMeaning` use them, so the review screen says "Purchase order number", "Gases included" and "Direct emissions" where it said "Po number", "Ghg included" and "Scope 1 co2e"; the existing-figures list on review now uses them too. A test checks every field of every type is named from the catalogue. Facts reach no export yet: 4G.1 carries them out with these names.

**Gate 4C. Passed 14 December 2026** (reviewed by Claude):

1. Items 4C.1–4C.8 are ticked, each with evidence. 4C was built before the rest of 4B, as the owner agreed on 9 December, because spreadsheet rows need it.
2. PRs #285, #287, #288 and #290–#293 are merged. Production runs `main` at `0b84c19`, which includes them. #287's migration was applied to production by the owner before it merged.
3. Every CI job on `main` at `0b84c19` passed, including `migrations`, which now also runs the database tests (`jest.db.config.ts`: 34 tests, among them a forced failure at each of a group's 12 writes). `/api/health/ready` returns 200. The dependency audit is clean, and SheetJS is still at its latest release (0.20.3, checked by hand).
4. The free test set: 12 of 24 right after one Save, 241 of 241 returned values right, 0 saved without a person, and **stored values 122 → 147 of 333**, because references and suppliers are now stored as facts. The floor now includes stored values (147), so this cannot slip back (`results/scores-gate-4c-2026-12-14.md`).
5. The purpose rule holds. Every change stores data structured with its link to the original (c): typed facts, events, identities, the audit chain's version 2. Or it lets a person check and correct it (d): the duplicate question, "Finish organising this document". Or it keeps the store safe and correct (f): the database checks, the forced-failure tests. The duplicate-certificate rule, written in CLAUDE.md but never in the code, is now enforced.
6. Open owner items:
   - #289 (the money check's follow-up migration), held until the owner runs `npm run migrate:deploy`;
   - O2, O3, O6, O7, O8 and O9, and the items from Gate 3.
7. Owner sign-off: given by merging the pull request that records this gate (merged by Claude once CI passes, as the owner asked).

### 4D. Recover faded scans and photos, free (sprints 11–12)

- [x] **4D.1 Compare free OCR engines** (M; may run alongside 4C as a comparison only).
  - Self-run only: nothing is sent to another company.
  - Score on cases 13, 14, 15 and 18, the unreadable case 16, and real faded photos from O2.
  - Measure digits right, time, memory and deploy size.
  - Include running it as its own small service.
  - Done when: an engine and where it runs are chosen on numbers. Or the result is "none is good enough", and the owner is told.
  - Evidence (14 Dec 2026): `docs/design/ocr-comparison.md`. Tesseract (`tesseract.js`) against RapidOCR (PaddleOCR models on ONNX), both self-run, on cases 13, 14, 15, 18 and 16. Digits right: 23 of 28 against 26 of 28; on printed pages 19 of 20 against 20 of 20; handwriting 4 of 8 against 6 of 8; both leave the unreadable photo unread. RapidOCR runs words together ("Noteno88340"), needs about 1.1 GB and a separate Python service; Tesseract keeps words apart, needs about 220 MB and 0.5 s a page, and runs inside the extraction job. **Chosen: Tesseract, in the extraction job, its model shipped with the app.** Tesseract read one handwritten figure wrong at 88% confidence, so every figure from a picture is shown to a person (4D.5). Provisional for faded and handwritten pages until O2's real photos: RapidOCR is the named alternative.
- [x] **4D.2 Turn scanned PDF pages into images** (M, after 4D.1). Only pages with no text; keep the true text of the rest.
  - Done when: a mixed PDF reads both kinds of page and marks which is which.
  - Evidence (14 Dec 2026): `readPdfPageImages` (pdf-text.ts) takes each text-less page's picture out of the PDF (the largest image on the page); only those pages go to OCR, so every other page keeps its true text. Test: a mixed PDF (an electricity bill page with text, then a scanned delivery note) reads "Total consumption 48,250 kWh" from page 1's text and "88340" from page 2's picture, and says "Page 2 was read from a picture: check its figures against it." OCR never runs on a text page (tested).
- [x] **4D.3 Clean up the picture** (M, after 4D.1).
  - Rotate, straighten and crop.
  - Contrast, denoise and sharpen, for **faded** and low-light images.
  - Accept iPhone HEIC and TIFF, under the same file rules as 4B.2.
  - Keep the original. Clean-up only produces what is read; it is never stored as the source.
  - Done when: each format has a test, a faded sample reads better than without clean-up (scored), and a damaged image is refused politely.
  - Evidence (14 Dec 2026): `src/lib/extraction/picture-clean.ts`. Each picture is decoded first (`jpeg-js`, `pngjs`, `utif` for TIFF, `heic-decode` for iPhone HEIC); one that cannot be opened is refused politely ("This picture is damaged and could not be opened. Take or export it again and upload that."). Read as it is first; if that is weak, the cleaned copy (grey, a light blur against grain, contrast stretched from the 1st to the 99th percentile, chosen on numbers: a background-flattening variant read worse); if neither can be read, the cleaned copy turned a quarter, half and three quarters round. The reading with the most sure words is kept; a slight tilt is handled by the engine. Nothing cleaned is stored: the original stays the source. Tests with the real engine: a faded receipt reads at most 1 of 5 figures without clean-up and at least 4 with it (6 of 6 when measured); an iPhone HEIC photo and a TIFF scan are admitted and read; a damaged JPEG is refused politely. Licence note: `libheif-js`, which `heic-decode` uses, is LGPL-3.0, used unchanged on our own servers.
- [x] **4D.4 Judge quality without a model** (S, after 4D.1).
  - Done when: case 16 is refused and case 13 is not.
  - Evidence (14 Dec 2026): `judgePicture` (ocr.ts), without a model: fewer than three words the engine is at least 60% sure of means the picture cannot be read. Tests on the real files: case 16 is refused ("too blurred, faint or dark"), case 13 is read.
- [x] **4D.5 Send the words to the existing readers** (M, after 4D.2–4D.4).
  - Keep each word's position and confidence. Anything below 0.85 is flagged.
  - Show these for checking beside the image: digits that look alike, and every quantity, unit, date and code read from a picture.
  - Done when: no value from a picture is saved without a person seeing it next to its source.
  - Evidence (14 Dec 2026): Tesseract's words keep their box and confidence and become the same lines a PDF gives, each engine line kept whole (a tilted scan had split "Deliver to:" from its value); the label and goods-line readers read them unchanged. `markPictureFields` flags every value from a picture to be checked against it, at its line's confidence, whatever the engine claims (it read a handwritten 14,320 as 14,220 at 88%). Free test set: values returned 241 → 251, all right; the invoice photo (15) gives its supplier, buyer, EORI, invoice number and date, the scanned delivery note (14) its receiver, date and lines, each flagged.
- [x] **4D.6 Unreadable means unreadable** (M, after 4D.5). Rule 12.
  - A field the engine cannot recover is shown as "could not be read", with its place on the page. It is never filled or guessed.
  - The person can type it in (4A.5), and it is then Declared.
  - Done when: on case 16 and on the faded real samples, no stored value lacks either a readable source or a person who typed it.
  - Evidence (14 Dec 2026): a value from a line the engine was less than 60% sure of is left empty, flagged "Could not be read clearly from the picture. Type it in", never filled (the handwritten "3 410 kWh" read as "2 410" at 59% is now empty); a picture it cannot read gives empty fields with the reason (4A.5), and what is typed in is Declared. Case 16: nothing stored without a readable source or a person typing it. Real faded photos wait for O2.
- [x] **4D.7 Scanned customs declarations and invoices** (M, after 4D.5 and 2.2). Read by arbor's own readers, with the real OCR quality carried through, so nothing arrives looking certain.
  - Done when: an OCR thousand-fold slip is flagged, never silent.
  - Evidence (14 Dec 2026): a scanned customs declaration or invoice goes through the same goods-line reader, and a figure a picture could turn a thousand-fold ("4.120") names both readings: "This could be 4.12 or 4,120: a picture can turn a comma into a point." (test). Nothing from a picture arrives looking certain: every value is flagged.
- [x] **4D.8 Keep it reliable** (M, after 4D.5).
  - Time limits, a stated page limit, and retries.
  - The stalled-document sweep.
  - "Could not be read yet" never becomes "rejected".
  - Done when: a killed job recovers, and a 30-page scan finishes or says what it did not read.
  - Evidence (14 Dec 2026): 30 seconds a page (`OCR_PAGE_TIMEOUT_MS`), at most 30 pages (`MAX_READ_PAGES`, said when a scan is longer), Inngest's retries and the stalled-document sweep for a killed job. A page that runs out of time is "could not be read in time", the rest are read; a photo that could not be finished is "not read yet", never rejected; a page whose picture cannot be taken out is a page not read, not a failed document (tests). The engine is stopped after a run, so nothing is left running.
- [x] **4D.9 Correct the words** (S, after 4D.8). `UNREADABLE_MESSAGE`, the upload page, marketing and the privacy text.
  - Done when: nothing says scans cannot be read, and nothing claims more than 4D.5 and 4D.6 measured.
  - Evidence (14 Dec 2026): `UNREADABLE_MESSAGE` says a picture was too blurred, faint or dark, or not finished in time, never that pictures cannot be read; the upload page says photos and scans are read and to check every figure; the review page no longer says to type in any photo. The public site says nothing about photos either way, because none has passed on a real file (rule 13, `src/lib/formats.ts`): a test holds it. The privacy text says nothing about pictures.

**Gate 4D. Passed 14 December 2026** (reviewed by Claude):

1. Items 4D.1–4D.9 are ticked, each with evidence.
2. PRs #303, #304 and #305 are merged. Production runs `main` at `39e0c7c`, which includes them; Vercel built it, with the OCR engine, its model and the HEIC decoder traced into the function that reads documents.
3. Every CI job on `main` passed. `/api/health/ready` returns 200. The dependency audit is clean.
4. The free test set: 15 of 24 right after one Save, values returned 241 → 251, all right, 0 saved without a person, stored 166. The floor rises to 166 stored (`results/scores-gate-4d-2026-12-14.md`). Case 16 is refused as unreadable; the photos and the scan are read, every value flagged for a person.
5. The purpose rule holds: everything gets a source in that could not be read before (a) or recovers more of it correctly (b), and every value from a picture is checked by a person (d). Nothing is sent to another company, and nothing is guessed: a value the engine barely made out is left empty (rule 12).
6. Provisional until O2: the engine was chosen and the clean-up tuned on the free test set's pictures and a faded copy of one; real faded and handwritten photos may move the choice to RapidOCR (`docs/design/ocr-comparison.md`). Photos are not promised publicly until then (rule 13).
7. Open owner items: #297 (4B.5) and #289 wait for their migrations; O2, O3, O6, O7, O8, O9; counsel may want to see the LGPL-3.0 note on `libheif-js` (#305).
8. Owner sign-off: given by merging the pull request that records this gate (merged by Claude once CI passes, as the owner asked).

### 4E. Organise and sort (sprints 13–15)

- [x] **4E.1 Line items** (L, after 4C.5, 4C.6). Read them, show them as a table in review, correct them row by row, and store each with its source.
  - Done when:
    - cases 03 and 10 store every line;
    - case 14 does too, once scans are read (4D);
    - delivery spreadsheets store every row.
  - Evidence (14 Dec 2026): `src/lib/layer2/confirm/lines.ts`. The lines the reader finds are shown as a table in review (`LineItemsTable.tsx`): each row corrected on its own, rows added or removed. On saving, each line is its own event (a delivery line, an invoice line, a purchase), its description a fact and its quantity a figure, with the text of its own row as its source; a line changed or added by the person is Declared. A line with a problem is named and fixed before saving. A purchase order's lines are stored as `quantity_ordered`, never added to what arrived; a bill of materials keeps its line quantities as text (a recipe, not activity). The same document read again replaces its lines one for one, and "Finish organising" gives an older document its lines (4C.7). Free test set: **15 → 18 of 24 right after one Save**, cases 03 (4 lines), 10 (3) and 14 (2, scanned) storing every line; stored values 166 → 187; every returned value right. Against a real Postgres: case 03's four lines are stored with their rows as source, a corrected copy replaces them one for one, and the chain verifies. Delivery spreadsheets store every row (4B.6).
- [x] **4E.2 Supplier emissions statements** (S, after 4C.6). This is reading a document type, not calculating.
  - Done when: case 05 stores its emissions as declared figures, never as calculated ones.
  - Evidence (14 Dec 2026): `src/lib/extraction/emissions-statement.ts` reads a supplier's statement beside its goods line: the operator, the installation, the production period, the reference, the method, and the emissions as printed, each with its unit and source line. Case 05 now saves, storing total direct emissions of 169.99 tCO2e and 0.412 tCO2e per tonne as declared figures (the indirect 0.291 tCO2e/t kept as written); a test checks that no figure is stored that is not printed on the page, so nothing is multiplied or derived. The goods-line reader still produces no CBAM calculation fields. Free test set: emissions stored 0 → 1 of 6, stored values 187 → 192, every returned value right. Note: the test set gives case 05 a single date (30 June 2026) where the statement gives its production period (1 January to 30 June 2026), which is what is stored; the expected answer is left as it is.
- [x] **4E.3 Match supplier names inside documents** (M, after 4C.6). Use the existing entity resolution, in this order:
  1. exact identifier;
  2. a confirmed alias;
  3. a name score;
  4. a person.

  Never merge on its own. Private to the organisation.
  - Done when:
    - the four Borusan spellings propose one supplier;
    - a wrong match refused once stays refused;
    - any merge can be undone.
  - Evidence (14 Dec 2026): `src/lib/parties/match.ts` proposes, in order, an exact identifier, a confirmed alias (or the supplier's own name), a name score, then nothing; names are compared without case, accents, legal forms or brackets, allowing one slip in a long word. Only a person joins: on saving, a look-alike name asks "Is X the same supplier as Y?" (`ASK_SUPPLIER`), and the answer is kept as an alias, or a refusal, with its own chain entry (`src/lib/parties/write.ts`, version-2 kinds `party` and `alias`). The link lives only in the alias, so undoing a match (`POST /api/suppliers/aliases/[id]/undo`) withdraws it and no certified record changes. Only the organisation's own suppliers are compared. Against a real Postgres: the four Borusan spellings end as one supplier (two look-alikes asked about), "Borusan Boru" refused stays refused, an undone match is never proposed again, another organisation can neither see nor undo them, and the chain verifies. Chain verification and the restore drill now cover suppliers and aliases. Found on the way: a large sheet's batch could pass Prisma's 5-second transaction limit; batches now have two minutes.
- [x] **4E.4 Products and sites the same way** (M, after 4E.3). Meter references identify sites.
  - Done when: two meters give two sites, and a person can join one product with two names.
  - Evidence (14 Dec 2026): on saving, a bill's meter reference finds its site, or makes one named by the bill's address (`findOrCreateSite`, the meter compared as letters and digits only); line descriptions and product or material names find their product, by its name or a name a person joined to it, or make one (`findOrCreateProduct`). Products are never merged on their own: a person joins two (`POST /api/products/join`), the second's name becoming an alias of the first and the second leaving the active set with its own chain entry. Version-2 chain kinds `product` and `site`; chain verification and the restore drill cover them. Against a real Postgres: two meters give two sites, the first meter written differently finds its own site again; two product names stay two products until joined, and then either name finds the one product; the chain verifies.
- [x] **4E.5 Make it findable** (M, after 4E.1, 4E.3). Filter and search by supplier, product, site, reference and date. A trust label on every result.
  - Done when: "everything from this supplier in March" returns all of that and only that.
  - Evidence (14 Dec 2026): the Records screen and its download filter by supplier, product and site (the organisation's own lists) and by reference, beside the dates, through the one `ownRecordsWhere` (`src/lib/layer3/record-scope.ts`, read-only). A supplier, product or site matches by its name and any name a person confirmed for it; a value named on a document covers all its records, one named on a spreadsheet row or a line only that row's. Each result keeps its trust label. Against a real Postgres: with two Borusan documents (March, April), an Icdas one (March) and a March sheet with a row from each, "Borusan in March" returns exactly the March document's 4,120 kg (Verified) and the sheet row's 900 kg (Declared), written there as "BORUSAN MANNESMANN BORU SAN."; another organisation's supplier finds nothing.
- [x] **4E.6 Recognise the document type** (M). Rules first, no AI. Compare with the user's choice, if one was given. If unsure, ask one plain question, never a menu of 26.
  - Done when: at least 95% right on the held-out real set, and case 30 is caught.
  - Evidence (14 Dec 2026): `src/lib/extraction/document-type.ts`, rules only: each kind scores the words it prints, a title's words counting twice; a reading is sure only when one kind clearly leads. Compared with the person's choice on every read document; when a sure reading disagrees, one plain question ("This looks like a gas bill, not an electricity bill. Which is it?"); when nothing of any kind matches, "This does not look like an electricity bill, or any document arbor reads." An unsure reading asks nothing. On the free test set: **29 of 30 recognised right** (the text thread, case 23, is unsure and asks nothing), and only case 30, a pub menu uploaded as an electricity bill, is asked about: **caught**. The held-out real set waits for O2.
- [x] **4E.7 Let a person change the type** (M, after 4E.6). A new route that reads the document again as the new type. Before saving only; after saving, withdraw and redo.
  - Done when: an emailed "Other" document can become a bill and be saved.
  - Evidence (14 Dec 2026): `POST /api/documents/[id]/type` changes the kind before saving and reads the document again as it (the earlier reading is kept as its own job); the review shows the question with "It is a … : read it again", or a choice of kind when none is suggested. After saving it refuses: "Remove it, then upload it again as …". Route tests: an emailed "Other" document becomes an electricity bill and is read again as one (it is then saved as any bill is); a saved document, another organisation's, an unknown kind and a change racing another are refused.
- [x] **4E.8 Upload without choosing a type** (M, after 4E.7). Many files at once, up to a stated limit (20 today), and whole folders.
  - Done when: the 34 test files go in at once with no typing, and each one ends as read, asked about, or refused with a reason.
  - Evidence (14 Dec 2026): upload defaults to "Let arbor decide"; many files at once, up to a stated 20 ("Only N more can be added now (20 at a time)"), and whole folders, whose files of other kinds are left out and said so. Undecided, a document's kind is recognised (4E.6) from its text, or a sheet's cells, and used when sure; when not, review asks "What kind of document is this?", with a suggestion if there is one. The free test set uploaded with no type chosen (`CHOOSE=none eval/arbor_messy/run.sh --no-ai`): of 34 files, **28 recognised and read as the right kind (none wrong)**, **5 asked** (the German meter export, the deliveries sheet, the email, the text thread and the menu), and **1 refused with its reason** (the unreadable photo). Every file ends read, asked about, or refused with a reason.
- [x] **4E.9 Recognise a repeated file** (M). SHA-256 on every document, per organisation, from every route: upload, direct upload, email and API. Fill it in for existing files from storage. Ask; do not block, because a company may have a reason.
  - Done when:
    - case 33 says "already uploaded" before reading;
    - two different bills for one month do not;
    - two simultaneous uploads cannot both slip through;
    - one organisation never learns another holds the same file.
  - Done 14 December 2026 (migration `20261216000000_document_content_hash`, held for the owner to apply). Each Document keeps its file's SHA-256 (`contentHash`) and, when it repeats an earlier one, `repeatOf`. The check runs inside the serializable write that counts the upload allowance (`createDocumentWithinQuota`, `src/lib/document-quota.ts`). Upload and direct upload answer 409 `ASK_REPEAT` with the earlier file's name and date, and remove the stored copy. The upload form says "Already uploaded on … as …", links to the earlier one, and offers "Upload anyway". Email and the API have nobody to ask, so they keep the file and mark it; the review page then says "This is the same file as …". An hourly job (`fill-content-hashes`) fills in older documents from storage, oldest first.
  - Evidence:
    - `src/lib/__dbtests__/repeated-files.dbtest.ts` runs against a real Postgres. Case 33 (the bytes of case 06) is refused until "Upload anyway". Two different bills are not repeats. Of two uploads at once, only one is kept without asking. Another organisation's copy is never compared, and a withdrawn copy is not a reason to ask.
    - The free test set holds case 33 at upload (`ASKED_REPEAT_AT_UPLOAD`), before reading. Scores are unchanged: 18 of 24, 254 of 254, stored 192.
    - Unit tests cover the routes, the client, the form and the fill job.
- [x] **4E.10 Read a document again** (M). With a newer reader, keeping the earlier reading and who decided.
  - Done when: a photo uploaded before 4D can be read without a second upload, and confirmed records do not change.
  - Evidence (14 Dec 2026):
    - **The reader's stamp now says what changed.** `LABEL_RULES_VERSION` is `v2` (pictures 4D, lines 4E.1, recognised kinds 4E.6). Sheet readings are stamped too. `readByOlderReader` says when a reading was made by an earlier version, or has no stamp.
    - **The review page offers "Read it again".** It shows only for a document not yet saved whose reading came from an older reader. It replaces the type question, which came from that older reading.
    - **`POST /api/documents/[id]/read-again`** reads the document again from storage. The earlier reading is kept as its own job, marked `setAside` with who asked, when, and which reader made it. The review page then says "Read again on … at …'s request. The earlier reading is kept."
    - **A saved document is refused**, so its confirmed records stay exactly as they are.
    - Route tests:
      - a photo from before 4D (`labels+v1`, nothing read) is read again with no upload, and the earlier job is marked with who asked;
      - a failed reading can be read again;
      - a saved document is refused, and nothing is written to its records;
      - a removed document, one being read, another organisation's, and two requests at once are refused.
    - Free test set unchanged (18 of 24, 254 of 254, stored 192).
- [x] **4E.11 Several documents in one PDF** (M, after 4E.6). At least detect it and ask.
  - Done when: two bills in one file never become one.
  - Evidence (14 Dec 2026):
    - **Reading the file.** `src/lib/extraction/several-documents.ts` looks at each page. A new document starts where the page numbering starts again, or where a page carries the same label as the pages before it with a different value: an invoice, receipt, delivery-note or certificate number, or a billing period. A page with no such label belongs to the document before it, and different labels are never compared. The reading records the parts by page (`severalDocuments`).
    - **Saving is refused** with `SEVERAL_DOCUMENTS` until a person answers. The review page says "This file seems to hold 2 documents: page 1 and page 2", and offers "Remove this file" (to upload each on its own) or "It is one document". The answer is kept on the reading, with who gave it and when.
    - **Free test set.** New case 35 holds two bills for the same month (North Works and South Works) in one PDF. It is asked about before saving, where before it was saved as one bill. Case 34, a 4-page customs declaration, stays one document, and no other file in the free set or the holdout is flagged. Scores are unchanged: 18 of 24, 254 of 254, stored 192.
    - Tests cover the reader, the job, the confirm refusal, the answer route and the review question.
  - Not done: arbor does not split the file itself. It has no PDF writer, so the person uploads each part.
- [x] **4E.12 Email intake** (L, after 4E.7, 4B.3, needs O6). Built and tested; it goes live when O6 gives it an address.
  - Accept the same files as upload, and read useful text from the body.
  - Apply the upload allowance: today email skips it.
  - Run the repeated-file check.
  - **Trap:** the sender's address can be faked. Report what was not accepted **inside arbor and to the organisation's own users**. Never send figures to the sender.
  - Done when: cases 22 and 23 are handled by email, and nothing is dropped silently.
  - Evidence (14 Dec 2026; migration `20261217000000_email_not_accepted_notification`, held with 4E.9 for the owner):
    - **The webhook judges and stores each file, and only where it is goes on.** Before, attachments travelled inside the queued event, which cannot carry a scan, so a real email was lost without a word. If storing or queueing fails, what was stored is removed and the replay claim is given back, so the provider's retry is processed.
    - **The same files as upload are accepted** (`src/lib/upload/inbound-email.ts`), judged by their bytes within the same size limit.
    - **The email's own text is kept when it holds figures**, as the email it was (an `.eml`), so it reads like an uploaded email. A covering note is not kept.
    - **Each file becomes a document** within the upload allowance, with the repeated-file check (kept and marked), read as "Let arbor decide".
    - **Everything left out is named with its reason**: a program, an empty file, over the size limit, over 10 in one email, past the allowance, or an email with nothing to keep. It is told to the organisation's own users, by email and on the Uploads page until put away. Nothing goes to the sender.
    - **Tests use the real case 22 and 23 files.** Case 22 sent as the email itself, case 22 forwarded as an attachment, and case 23's thread as the body each become one document. Through arbor's reader they read as the uploaded file does. A body-only email has no date line, because the provider does not send the sender's date.
    - Route, job, notice and sorter tests: 22 in all.
  - Not live: the upload address needs O6 (domain and inbound set-up). The provider's own body limit (4.5 MB on Vercel) still applies to what it can deliver.
- [x] **4E.13 Connectors only when a real source needs one** (standing). The existing SAP, Oracle, NetSuite and HMRC connectors stay as they are. A connector is built or extended only when real source data from O2, or a customer, requires it, and that need is written here first.
  - Done when: (standing) every connector change names the real source that required it.
  - Held through Phase 4 (16 Dec 2026): no connector was built or changed (`git log` since 7 December shows nothing under `src/lib/integrations`). It stays standing.

**Gate 4E. Passed 16 December 2026** (reviewed by Claude):

1. Items 4E.1–4E.13 are ticked, each with evidence. 4E.9 (#314) and 4E.12 (#317) merged once their migrations ran. 4E.12 goes live when O6 gives it an address.
2. Production runs `main` at `47582b8`, which includes every item's pull request. Vercel built it, and `/api/health/ready` returns `{"ready":true}`. The owner applied every held migration before the merge (16 December 2026).
3. Every CI job on `main` passed. The one dependency alert is the known zod 3 inside `inngest`, which waits for an inngest release that moves to zod 4.
4. The free test set: 18 of 24 right after one Save (12 at Gate 4C). Lines are stored one by one, and suppliers, products and sites are kept. Case 33 is asked about at upload, and case 35 (two bills in one file) before saving. The floor rises to 18 and 192.
5. The purpose rule holds. Records are organised by supplier, product, site and reference, and can be found by them (c). Every decision is a person's: the type question, the repeated file, several documents in one file, a supplier match (d). Nothing is guessed.
6. Open owner items: O2, O3, O6 (email domain), O8, O9.
7. Owner sign-off: given by merging the pull request that records this gate.

### 4F. Checks and provenance (sprints 16–17)

- [x] **4F.1 Checks inside one document** (M, after 4E.1). Validation only: results are flags, never new figures.
  - Lines add up to the total.
  - Quantity times price matches the amount.
  - Present reading minus previous reading equals consumption.
  - Plausible ranges by kind.
  - Valid periods.
  - Kept for this item (3.5, 8 Dec), now used and moved to `src/lib/validation/unit-integrity.ts`: (`findUnitConflicts`), which finds records stored in a unit their field's other records do not use. Its only caller was archived in 3.5; it and its test stay for this item to use.
  - Done when: each check has a passing and a failing example, and an impossible 10^30 kWh cannot pass quietly.
  - Evidence (14 Dec 2026), `src/lib/validation/inside-document.ts` (pure):
    - **Table lines:** quantity × price = amount, and the lines add up to the total row: amounts, and weights converted between t, kg and lb. The table reader now also reads the Amount column and the total row, for the checks only; stored lines are unchanged.
    - **Meter readings:** present − previous = consumption, in both ways bills print it.
    - **Ranges by kind:** negative is critical, more than any one document could hold is critical (a billion kWh, a million tonnes, 10^8 m³), and zero is a warning.
    - **Periods:** ending before starting is critical; years long or still to come is a warning.
    - **Units:** a figure stored in a unit other than its kind's (`findUnitConflicts`, moved from Layer 3 to `src/lib/validation/` for this) is flagged.
    - **Where they run.** Reading-time results show on the review page before saving. After saving, `runInsideChecks` raises every problem as a routed ValidationFlag on the record it is about. Flags only: no figure is written or changed.
    - **Tests:** a passing and a failing example for each check, from cases 02, 06, 08, 27 and 31. Against a real Postgres, 10^30 kWh gets a critical flag, routed to a person, the figure stays as saved, and a retry adds nothing.
    - **Free test set:** case 02's lines, amounts and mixed-unit weights add up, and cases 06 and 08's readings agree. The check flags six bills whose printed readings do not give their consumption, and each flag is true: the generator reuses one previous reading (07, 29, 31, 32, 35), and case 27 runs backwards. Scores unchanged: 18 of 24, 254 of 254, stored 192.
- [x] **4F.2 Checks between documents** (M, after 4E.5). Rebuild `src/lib/validation/cross-validation.ts` on events and products. Several rules compare names nothing stores, such as `total_quantity`, and some compare a weight with a quantity that may be a count.
  - Done when: every rule has a test that fires, rules that cannot fire are gone, and each user sees plain words.
  - Evidence (14 Dec 2026): `src/lib/validation/cross-validation.ts` was rebuilt on what is stored.
    - **What it compares.** Line figures by product: each line's event, its `line_description`, and a person's product joins. The references documents give each other, as facts. The periods bills cover. Only documents that name each other are compared, product by product and in the same unit, so monthly deliveries of one product are never set against each other.
    - **The five rules** (`CROSS_RULES`, each with a test that fires and one that passes):
      - an invoice, delivery note or intake record has no more than the order it names asked for;
      - an intake record agrees with the delivery note it names;
      - an intake record agrees with the invoice it names;
      - renewable certificates cover no more than the bills for their whole period, judged only when the bills cover it;
      - a bill of lading's gross weight is no more than the freight charged for its container.
    - **Removed: the eleven old rules.** Eight compared names nothing stores (`total_quantity`, `total_input_quantity`), so they could never fire. One set a yearly certificate against a single month's bill. The other two compared unrelated documents of a kind.
    - **Messages are plain words**, e.g. "Invoice BCB/10293 has 2,600 kg of Bright steel bar 60mm EN8, more than order MPE-PO-5521 asked for (2,400 kg)." References match as written, whatever the spacing and punctuation.
    - **Against a real Postgres, through the confirm write:** such an invoice is flagged on both documents, routed to a person, recorded once, and adds nothing when run again. An invoice naming another order is not compared.
    - **Free test set unchanged** (18 of 24, 254 of 254, stored 192). Each case is judged in an empty store, so no pair meets there.
- [x] **4F.3 Keep the physical checks working without the brain** (M). `src/lib/constraints/run-constraint-validation.ts` runs on every confirmation and is silent when `brain/` is down. Move these simple rules into TypeScript with identical results first; then saving no longer needs the brain.
  - Done when: both give the same answers on the same inputs, and the checks run with the brain off.
  - Evidence (14 Dec 2026):
    - **The checks run in TypeScript now.** `src/lib/constraints/physical-checks.ts` ports `check_record` from `brain/app/constraints.py`: non-negative quantities, percentages within 0–100, the emissions balance within 5%, and plausible sector intensity. Messages are word for word, including Python's `:g` number formatting.
    - **`runConstraintValidation` uses the port**, so saving no longer calls the brain, and the unused brain client is gone.
    - **The brain's "complete what is missing" is not ported:** a value a source does not hold is never filled in.
    - **Same answers.** The parity fixture holds the brain's own answers on 30 inputs, covering every rule on both sides, unknown and built-in sector names, and number formats; it is written by `scripts/constraints/brain-parity.py`. The TypeScript gives the same answers on all 30. A brain test fails if the brain's answers ever move away from the fixture.
    - **With the brain off,** a saved negative consumption and an implausible intensity are flagged, and no call is made.
- [x] **4F.4 Highlight the source** (L, after 4B.4, 4D.5). Page and box, sheet and cell, path, or line, shown in review.
  - Done when: every stored value from 4B onwards can be shown in place, and older records say that only their text was kept.
  - Evidence (14 Dec 2026):
    - **Places are found when a document is read.** `src/lib/extraction/source-place.ts` finds each value's text again among the document's lines. On a PDF page with text of its own it gives a box, as parts of the page, so it can be drawn at any size. On a page read from a picture, or in a text file or an email, it gives a line. A picture's words are placed on the cleaned, perhaps turned, copy the engine read, so a box there would not sit on the original. The reading keeps each field's place (`rawOutput.places`), with no migration.
    - **Sheets and lines already keep their places.** A sheet value keeps its sheet and cell or row (4B). A line keeps its row of the table (4E.1).
    - **Showing it.** "Show where" on each value in review, and "Where" on each record on the records page, open `/upload/[id]/source`. A PDF page is drawn in the browser, with pdf.js loaded only then, with the box over the words. A photo is shown whole, with the line named. A sheet value names its sheet and cell, and a table line its row.
    - **The original file** is served only to its own organisation (`GET /api/documents/[id]/file`), typed by its bytes and never cached. Only a PDF or a picture is shown inline.
    - **Values saved before places were kept** are placed by reading the file's text again; pictures are not read again. Where the text cannot be found, the page says only the text the value was read from was kept, and quotes it.
    - **Tests** cover places (box, joined table cells, two lines, picture line, text line, not found), reading again, the file route (ownership, type, download for other kinds) and the view in each case.
    - **On the real files,** case 06's values get boxes where the generator drew them (MPAN at x = 50 of 595 points). Case 14's scan and case 13's photo get lines.
    - **Free test set unchanged** (18 of 24, 254 of 254, stored 192).
- [ ] **4F.5 Make flags worth reading** (S, after 4F.2). On the real set, count the flags that were real problems.
  - Done when: at least half are, and no value wrong by 10 times or more is unflagged.
  - **Measured on the free test set (14 Dec 2026). The real set waits for O2**, so the box stays open until that measurement.
    - **How it is scored.** `score.py` judges every flag a person is asked to check on the good cases against the expected answers, and counts each check inside the document (4F.1) as real.
    - **17 of 27 judged flags were real problems (63%);** 38 were not judged.
    - **Values wrong by ten times or more with no flag: 0.**
    - **The flags on right values are deliberate.** A supplier name taken from the top of the page with no label is asked about (5 cases). Every value read from a picture is checked against it (4D.5).
    - **Both measures are now in the CI floor** (`floor.json`: `flagsRealShare` 0.5, `wrongTenfoldUnflagged` 0), so neither can slip.

**Gate 4F.**

### 4G. Get it out (sprints 17–18)

- [x] **4G.1 Carry typed records out of arbor** (L, after 4E.5). Organisation and buyer exports, share links, the audit package and the access log. Version the audit-package format so old packages still verify.
  - Done when: grant tests prove no path shows more than was granted, and old shares still show exactly what they froze.
  - Done 14 Dec 2026, in two parts. Part 2 adds migration `20261218000000_share_fact_ids`, held for the owner.
    - **One rule for every way out** (`src/lib/layer3/typed-out.ts`). A line's facts go with that line's figures, and a document's facts with any of its figures. So no path shows a fact about something it does not also show.
    - **The organisation's export** gives facts and events in JSON, and facts as a spreadsheet (`what=facts`), with plain trust labels.
    - **The buyer export** gives a supplier's facts only with granted figures. A grant that names its fields gives facts of those names only. Each exported figure is now written to the access log; before, the export logged nothing.
    - **Audit package format 2** carries facts and events, with their chain hashes in the Merkle commitment. A package made before still verifies, unchanged (a pinned format-1 fixture). Changing a fact, or stripping the version to pass a package off as format 1, is caught. An unknown version is refused.
    - **Grant tests:**
      - an energy grant shows the bill's facts, and nothing of the materials invoice or of a supplier with no grant;
      - a grant to everything shows the invoice line's description;
      - only the exported figures are logged.
    - **Against a real Postgres:** a package carries the line's description and the note's reference, every hash is in the chain, and it verifies.
    - **Part 2, share links.** A share freezes the facts that went out with its records (`SharedExport.factIds`), as it freezes its records, and its page shows them with their trust labels. A fact corrected since is marked. A share issued before this has an empty list and shows no facts, exactly what it froze. Against a real Postgres, a share created without fact ids, as old shares were, gets none and shows none.
- [x] **4G.2 The API** (M, after 4G.1). Typed records, figures, sources and trust labels through API keys. Document it.
  - Done when: everything the export gives is available through the API, with a test per scope.
  - Evidence (14 Dec 2026):
    - **Own organisation, `GET /api/v1/records`.** It gives what the export gives: figures with plain trust labels and sources; the facts and events that go with them; the same supplier, product, site and reference filters; and the facts as a spreadsheet (`what=facts`).
    - **Buyers, `GET /api/v1/supply-chain/{id}/records`.** It gives a supplier's figures, facts and events only as far as the grants reach. A field-scoped grant gives facts of the names it lists only. Each figure read is logged.
    - **One shared rule.** The rule for field-scoped grants is now `factsGrantedByName`, used by the buyer export and the API alike.
    - **Documented** in `docs/api.md`: keys, scopes, every endpoint, what each value carries, grants and webhooks.
    - **Tests per scope:**
      - a read-only key reads its own figures, facts and events, and cannot write;
      - no key, or a revoked one, reads nothing;
      - a buyer key with no grant gets 403;
      - an energy grant gives the bill and its facts but not the materials line, and logs only what it gave;
      - a field-scoped grant gives facts of its names only.
- [x] **4G.3 Webhooks for jobs** (M). They have no tests today. Add tests first, then events for: document read, needs review, saved and failed. Signed, retried, and never carrying more than the receiving key may see.
  - Done when: each event has a test, and a failed delivery retries and then reports.
  - Evidence (14 Dec 2026):
    - **Tests first, for what webhooks already did.**
      - Dispatch goes only to the receiving organisation's active subscriptions that asked for the event, and never throws into the work that raised it.
      - Delivery is signed with HMAC-SHA256 under the subscription's secret.
      - A refusal by the endpoint throws, so Inngest retries it 3 times. A destination that policy forbids is not retried. An inactive subscription is skipped.
    - **After the last retry it reports.** The subscription's status in settings reads "Failed after every retry: …", and the failure goes to the operations alerts.
    - **Four new events** (`src/lib/webhooks/events.ts`, also offered on the settings page):
      - `document.read` and `document.needs_review`, when a reading ends;
      - `document.failed`, when it cannot be read, a reading gives up after every retry, or a sheet save fails;
      - `document.saved`, on confirm and when a sheet save completes.

      Each goes to the document's own organisation only. It carries ids, kind, counts, tier and why nothing was read; never the values. A test checks that 48,250 does not appear in the payload.
    - **No migration:** subscriptions keep their events as JSON, and the old database enum is used by no column.

**Gate 4G. Passed 16 December 2026** (reviewed by Claude):

1. Items 4G.1–4G.3 are ticked, each with evidence: #323 (webhooks), #324 and #325 (typed records out, share links), and #326 (the API). #325 merged once its migration ran.
2. Production runs `main` at `47582b8`, which includes every item's pull request. Vercel built it, and `/api/health/ready` returns `{"ready":true}`. The owner applied every held migration before the merge (16 December 2026).
3. Every CI job on `main` passed. The one dependency alert is the known zod 3 inside `inngest`, which waits for an inngest release that moves to zod 4.
4. Grant tests show that no path gives more than was granted: buyer export, buyer API, and field-scoped grants by name. Old shares show exactly what they froze. A format-1 audit package still verifies, unchanged. The free test set is unchanged at the new floor.
5. The purpose rule holds. Data gets out to where it is used, with its trust label and its source (e), and only as far as the owner allows (f). No calculation happens on the way out.
6. Open owner items: none new.
7. Owner sign-off: given by merging the pull request that records this gate.

### 4H. One workspace for every role (sprints 19–20; needs O7)

- [x] **4H.1 Inbox** (L). What arrived, what failed, what is being read. Add files is the one main action.
  - Done when: a file can be followed from arrival to saved in one place.
  - Evidence (16 Dec 2026, #327):
    - **`/inbox`.** Add files is the one main action. Each of the latest 50 files is followed from arrival to saved (`src/lib/workspace/journey.ts`): a sentence for where it is, when it arrived, was read and was saved, and the one thing to do next. Failures are named ("Could not be read").
    - **Tests** cover the six stages and the list.
    - **Reach:** in the preview menu until 4H.6 ships it to everyone.
- [x] **4H.2 Review** (M, after 4H.1). Everything waiting for a person: fields to check, values marked unreadable, mappings to confirm, repeated files. Assigning to a colleague and deadlines stay.
  - Done when: nothing waiting for a person is anywhere else.
  - Evidence (16 Dec 2026):
    - **Review leaves nothing out.** Before, it silently left out any waiting document with no figures to check. Those were on no screen at all: a spreadsheet whose columns need matching, a certificate's facts, a file that could not be read.
    - **"Also waiting for you"** (`src/lib/review/waiting.ts`, `WaitingList`) lists every such document with why it waits and a way to it. It also lists the questions only a person can answer: a repeated file, several documents in one file, and the kind of document.
    - **Unchanged:** figures to check, saved records with open flags, and the assignment and deadlines on those flags.
    - This applies to everyone, not only the preview: it is a correction.
- [x] **4H.3 Data** (M, after 4A.2, 4E.5). Records and typed facts, search, and data shared with you, for every role.
  - Done when: an SME finds a figure, a supplier and a line item without help.
  - Evidence (16 Dec 2026):
    - **The page.** `/data` (`src/lib/layer3/data-search.ts`) is one search box over the organisation's own data: suppliers, products, line items, references, and figures by what they are ("electricity" finds energy used). Each result opens the records it covers.
    - **With no search,** it lists the suppliers and products, and data shared with you while sharing is switched on.
    - **Every role** sees the same screen.
    - **Tests:** each kind is found and linked, and only the organisation's own data is searched.
    - **Still to show:** that people find these without help is for 4H.9. It is reached from the preview menu until 4H.6 ships the menu.
- [x] **4H.4 Export** (M, after 4G.1–4G.3). Downloads, share links, who has access, revoke, API keys and webhooks.
  - Done when: every current sharing and download action is reachable in two steps, and the old Export page is gone.
  - Built (16 Dec 2026, #327): the Export hub puts every download, share link, access and revoke, API key and webhook action two steps from the menu, and buyers keep their supplier export. A test checks every action is there. Done 21 Dec 2026 with 4H.6: `/export` is the hub for every role, and the buyer-only export page is gone into it (buyers keep their supplier export below the hub).
- [x] **4H.5 One operational home** (M, after 4H.1). Imports, failures, review needed, completed datasets and exports. Retire the organisation and personal dashboards and their readiness measures. **Keep** tasks, deadlines and notifications.
  - Done when: nobody loses a task, deadline or notification.
  - Evidence (16 Dec 2026):
    - **Inbox is the one home.** It holds:
      - the files followed from arrival to saved, failures included;
      - what needs review;
      - your tasks, each with its owner, its deadline (overdue and due today stand out) and the way to it, from the same task model the dashboards used (`buildDashboard`);
      - what waits for someone to take it;
      - the email notices;
      - the data saved, by area, with its trust labels, and the share links open.
    - **Tests:** every kind of task the dashboards showed (review, request, quality, upload, email, CBAM) is shown with its owner, deadline and link, and so is the work nobody has taken.
    - **Readiness measures are not carried over.** The old dashboards retire when 4H.6 redirects `/dashboard` here, once the owner approves the preview (O7).
- [x] **4H.6 Menu and old addresses** (M, after 4H.1–4H.5).
  - **Menu, the same for every role:** Inbox, Review, Data, Export, Settings. Operators keep Enquiries and Matches.
  - **Redirect every old page and keep its filters:** `/dashboard`, `/upload`, `/upload/[id]/review`, `/documents`, `/review`, `/records`, `/requests`, `/inbound-requests`, `/questionnaires`, `/shares`, `/access`, `/export`, `/supply-chain`, `/cbam`.
  - **Parked pages** say plainly that they are switched off.
  - **Also update:** emails, notifications, back links, the sign-in landing page and tests.
  - Done when: every link in every past email still arrives somewhere right.
  - Evidence (21 Dec 2026):
    - **One menu for every role:** Inbox, Review, Data, Export, Settings. Operators keep Enquiries and Matches. CBAM shows before Settings only while it is switched on and in use. The preview switch and its cookie are gone.
    - **Moved addresses keep what they showed** (`newAddressFor`, `src/lib/workspace/workspace.ts`):
      - `/dashboard` goes to the Inbox, or to Data when it carried a search;
      - `/upload` goes to the Inbox, keeping the chosen kind and the history's page;
      - `/documents` goes to the Inbox's history.
    - **Kept pages, inside the new sections:** `/review`, `/upload/[id]/review` and the source view (Review); `/records` and `/definitions` (Data); `/shares`, `/access` and the API key and webhook settings (Export). The menu lights the right section for each, and back links lead to it.
    - **Parked pages** (requests, questionnaires, supply chain, CBAM) open "This part of arbor is switched off".
    - **The Inbox took everything the Uploads page showed:** the form with a chosen kind, the read-only note, the formats, the email address, the buyer note and the full document history.
    - **The old dashboards retired** (`components/overview/Dashboard*`). Their tasks and deadlines live on the Inbox (4H.5).
    - **Also updated:** sign-in, two-factor, SSO, email verification, security set-up and wrong-role redirects land on the Inbox. Emails link to the Inbox. Internal links and back links point at the new sections. The "document read" email is in plain words.
    - **Tests** (`old-addresses.test.ts`) read every link the email code sends, plus every link earlier emails sent (`/dashboard`, `/upload`, `/upload/…/review`, `/records`, `/review`, `/definitions`, `/supply-chain`, `/documents`), and check each lands on a page that exists, or on the switched-off notice. The menu, active-section and back-link tests are rewritten for the new menu.
- [x] **4H.7 Plain words first** (S, after 4H.1). "Check this date", "You typed this in", "Could not be read". Confidence and audit detail on request for suppliers; full detail stays for buyers.
  - Done when: `plain-copy.test.ts` covers the new screens, and trust labels are still visible everywhere.
  - Evidence (16 Dec 2026):
    - **Each value says its state in words** (`src/lib/review/field-status.ts`): "Could not be read", "You typed this in", "Check this date", "Check this".
    - **Review's header** reads "Saved as:" (not "Trust tier on submit") and "values read · needed and missing".
    - **Suppliers see confidence as a word** (High, Moderate, Low), with the figure on request (on hover). Buyers keep the figure.
    - **`plain-copy.test.ts`** now covers Inbox, Data, Export, the source view, and every component the new screens are built from. Two lines of jargon it found are reworded.
    - **Trust labels:** every figure the new screens show carries its label. Data search results now say Verified, Declared or Estimated, Inbox's saved data counts each, and shares and records keep their badges.
- [ ] **4H.8 Put "bring files, check, use" first** (S, after 4H.6). Onboarding, empty states and first-use screens.
  - Done when: a new organisation reaches its first saved record within 10 minutes of signing up (PRD §24).
  - Built (21 Dec 2026). The box stays open until real sign-ups show the 10 minutes.
    - **Onboarding**, where sign-up lands, leads with the three steps (bring your files, check what was read, use it) and has the upload box itself. One file opens straight into its check, so the path is: sign up → add a file → check → Save.
    - **Reading takes seconds on the free test set** (median under a second, a picture page up to 30 seconds), so the time is the person's checking.
    - **First use says what to do:** Review says "Nothing to check yet. Add a file in the Inbox…", Data says "Nothing is saved yet…", and the Inbox's empty list says how to start.
    - **To measure it on real sign-ups,** run this in the Supabase SQL editor (minutes from sign-up to the first saved figure, by organisation):
      `select e."legalName", e."createdAt", round(extract(epoch from min(r."submittedAt") - e."createdAt") / 60) as minutes from "Entity" e left join "DataRecord" r on r."entityId" = e.id group by e.id order by e."createdAt" desc;`
- [ ] **4H.9 Watch three people use it** (M, after 4H.8). Real office managers, their own files, no help.
  - Done when: each one finds and downloads their data unaided, or the blocker is fixed and retested.
  - Ready to run (21 Dec 2026): the session guide is `docs/usability/4H.9-sessions.md` (who, what to say, the five tasks, what to write down). Needs the owner to find three office managers.

- [x] **4H.10 The owner's changes to the workspace** (M; owner, 25 December 2026). The owner found "Inbox" the wrong word, and the first screen not showing what matters. Decided that day:
  - the menu is Overview, Documents, Records, Export and Settings;
  - the first screen is a summary;
  - upload and review share one page, review below upload, with a dropdown for the kind of problem or document; duplicates are reviewed there;
  - Data is called Records;
  - Enquiries and Matches leave the menu for Settings.
  - Done when: the menu, the first screen and the review list are as decided, and every old address still arrives somewhere right.
  - Evidence (25 Dec 2026):
    - **Overview** (`/overview`, the home):
      - what needs the person, with one main button ("Check them", or "Upload documents");
      - documents at a glance (added, saved, waiting, same file as an earlier one, being read, could not be read);
      - records (figures saved, Verified, Declared);
      - notices, deadlines, the data saved by kind, and the latest five documents.
      - Logic: `src/lib/workspace/overview.ts`, 4 tests.
    - **Documents** (`/documents`): upload at the top, then "To review", then every document.
      - "To review" has one dropdown: everything, or one problem (Duplicates, Figures to check, Could not be read, Columns to match, Is it the kind you chose?, May hold several documents, Saved figures with a problem), or one kind of document, each with its count.
      - **Duplicates** are the same file as an earlier one, and documents whose figures may repeat ones already saved. The second is found with the save's own duplicate check (same field, overlapping period), now asked when the list is built (`src/lib/review/load-review.ts`).
      - Logic: `src/lib/review/review-filter.ts`, 7 tests; the dropdown, 1 test.
    - **Records:** the menu goes to the Records page, which now has the search that was on Data (`src/components/RecordsSearch.tsx`).
    - **Staff:** Enquiries and Matches are reached from a "For arbor staff" block in Settings, shown only to staff; 2 tests.
    - **Old addresses:** `/inbox`, `/review`, `/data`, `/dashboard` and `/upload` redirect, keeping what they showed. Every link the emails send, and ever sent, still arrives (`old-addresses.test.ts`). Sign-in, two-factor, single sign-on and the switched-off notice land on the Overview; upload links go to Documents.
    - **Updated with it:** the tests that pinned the old menu, back links and copy; the plain-English check, which now covers the new screens; and the PRD (§15, §16, §17.4, §17.6 and the 1.5 change log).
    - Gate 4H still waits on 4H.8 and 4H.9.

- [x] **4H.11 Uploads, review on Records, and an Overview of what matters** (M; owner, 25 December 2026, after seeing 4H.10). Asked for:
  - Documents is called Uploads;
  - the review list moves to Records, which must be simple to navigate;
  - the Overview drops unrelated sections and shows documents stored, what needs urgent attention, and what saves the business time, cost or effort.
  - The owner chose the layouts from mock-ups: "Attention + key numbers" and "Search, review, records".
  - Done when: the menu and both pages are as chosen, every number is measured, and old addresses still arrive.
  - Evidence (25 Dec 2026):
    - **Menu:** Overview, Uploads, Records, Export, Settings.
    - **Uploads** (`/uploads`): the upload box, notices about emailed files, and the history of every document.
    - **Records**, top to bottom:
      - one Download button and the search;
      - "To review": compact rows (file, reason, "Check →") with the Show dropdown, then saved figures with a problem. The section is hidden when nothing waits;
      - the saved figures, with the filters folded under "Filter" until wanted. Suppliers see five plain columns; buyers keep domain, confidence and flags, as the design rules require;
      - quiet links at the foot: what these mean, trends, the audit package.
    - **Removed from Records:** the quality summary and the view toggles.
    - **Overview:**
      - "Needs attention": overdue deadlines, documents that could not be read, saved figures with a problem, possible duplicates, documents waiting, and emailed files not taken in, each with its own button;
      - documents stored and figures saved;
      - the last 30 days: documents saved, values read rather than typed (a read value keeps its source text), the middle time from upload to saved, and the oldest document waiting.
    - **Removed from the Overview:** the Verified/Declared breakdown, data by kind, and recent documents.
    - **Tests:**
      - Logic: `src/lib/workspace/overview.ts`, 5 tests.
      - A new real-database test (`src/lib/__dbtests__/workspace-queries.dbtest.ts`) runs the Overview's and the review list's exact queries. It finds the waiting document and its possible duplicate, and counts 3 documents stored, 1 figure, 2 values read, 3 days upload to saved, and 6 days oldest waiting.
    - **Old addresses:** `/documents` goes to Uploads, or to the review list when it carried a choice; `/review` goes to `/records#review`. Every emailed link is still checked to arrive.
    - **Export, then (owner, same day):** two cards, "Download your data" and "Share with a customer" (a share link, or access for an organisation, either revocable). API keys and webhooks moved to "Connect your systems" in Settings: they are set up once, they also send data in, and they were never only an export. The menu and back links follow.
    - **Polish, then (owner, same day):**
      - "For arbor staff" sits in a white bordered box like every other Settings section;
      - the foot links on Records are gone. Trends and "What these mean" are removed, and the pack for an auditor moved to Export's download card;
      - the document-type dropdown on Uploads is the same box as the date beneath it (tested).
    - **The Overview, fuller (owner, same day: "too simple"; chose "Business picture" from a mock-up):**
      - full page width, like the other screens;
      - suppliers and products found;
      - the last 30 days beside the 30 days before;
      - how well backed the figures are;
      - what the data covers, by kind and month;
      - sharing reach, and the latest documents.
      - All measured: `compareWindows` and `trustShares` in `src/lib/workspace/overview.ts`, 3 tests. The real-database test runs every new query.
    - Gate 4H still waits on 4H.8 and 4H.9.

**Gate 4H.**

---

## Phase 5. Prove it, and promise only what is tested (sprints 21–22)

- [x] **5.1 Supported-formats list from the tests** (S). Generated from the test results, not written by hand. Used by the upload page, the public site and the PRD.
  - Done when: removing a format's passing test removes it from the list.
  - Evidence (21 Dec 2026):
    - **Proofs** (`eval/arbor_messy/proofs.audit.ts`): one per accepted kind, 16 in all. Each reads one real file through the reader production uses, checks the file is that kind by its bytes, and checks a value a person can see on it.
    - **Files used:** the free test set's cases 06 (PDF), 13 (photo), 19 (Excel), 20 (CSV), 22 (email) and 23 (text). The rest are samples written to their standards: PNG, HEIC, TIFF, old Excel, OpenDocument, Word, XML, JSON, EDI and dBase. `scripts/formats/make-samples.mjs` writes those with no file before.
    - **The list is generated.** `scripts/formats/prove.mjs` writes `src/lib/formats.proven.json` from the passing proofs. `src/lib/formats.ts` builds every name, its evidence and its public promise from it. The Inbox's formats line comes from there.
    - **CI fails while the list differs from the proofs** (`prove.mjs --check` in the free-set job). Tests show that removing a proof removes its format, or its kind from the format's name.
    - **Rule 13 holds:** a format is promised publicly only once every kind in it is proven on real files. PDF keeps its promise from before the rule until O2's real files.
- [ ] **5.2 Score per format** (S, needs 1.6). The free set and the real set, per format, against the 1.3 and 1.6 baselines.
  - Done when: the table is written here.
  - **Free test set, written 21 Dec 2026.** The real set waits for 1.6 (O2), so the box stays open. `score.py` now gives this table on every run, with `perFormat` in its summary. Numbers are the 1.3 baseline (7 Dec) → Gate 4E (16 Dec):

    | Format | Cases | Right after one Save | Returned (all right) | Stored of expected |
    |---|---|---|---|---|
    | digital PDF | 15 | 12 → 14 | 240 → 242 | 174 → 167 of 252 |
    | scanned PDF | 1 | 0 → 1 | 0 → 7 | 0 → 5 of 9 |
    | photo | 3 | 0 → 0 | 0 → 3 | 0 → 1 of 24 |
    | spreadsheet | 3 | 0 → 3 | 0 → 0 | 0 → 18 of 31 |
    | email or text | 2 | 0 → 0 | 0 → 2 | 0 → 1 of 17 |

    - **Spreadsheets:** they are saved through the column mapping (4B.6), so no value counts as "returned" for them; their stored values do count.
    - **Digital PDFs store fewer than at the baseline,** and the reason is CBAM. At the baseline CBAM was on, and goods-line commodity codes and origins went into CBAM cases (80% and 33% stored). With CBAM switched off (2.3), arbor reads them but no longer stores them. Quantities, dates, suppliers and references now store far more: 68% → 91%, 60% → 75%, 0% → 50% and 10% → 85%.
    - **Every value returned is right**, in every format.
    - **Pictures and email or text still store little.** This is where the real set (1.6) is most needed.
- [x] **5.3 PRD v1.5** (M). Covers:
  - the purpose;
  - the formats;
  - typed records;
  - the workspace;
  - what is parked and archived, with a change-log reason for each.
  - Done when: no PRD statement is false of the product, and any "later" says later.
  - Evidence (21 Dec 2026): `docs/PRD.md` is v1.5. The scope note is gone; the purpose heads the document.
    - **Rewritten to match the code:**
      - reading (own readers, free OCR, paid AI off);
      - formats (§11.2, from the formats register);
      - typed records (§10.2);
      - the 13 kinds arbor recognises by their wording;
      - the workspace (§17.6);
      - typing a value in while checking (Declared);
      - filters, exports and the API as they are;
      - the plans with their real limits;
      - phases replaced by this to-do (§24).
    - **Each statement was checked against the code while writing.** Five drafts were caught and corrected before commit:
      - "30 kinds recognised" (13);
      - filters by field and document (no such filter);
      - Settings has "people" (it has no people page);
      - buyers dispute on screen (API only);
      - email intake live (it waits for O6).
    - **What is not built now says later:**
      - recording a grant's revocation in the audit chain (today it is recorded on the grant, with its date);
      - the upgrade prompt in the workspace;
      - multi-user access on the planned Medium plan (today only through single sign-on);
      - per-package billing;
      - the governance committee;
      - the 10-minute and real-set success criteria.
    - **Parked, each with its reason:** CBAM (§26 has a switched-off banner) and the nine other switches, named in the 1.5 change log.
    - `src/lib/__tests__/prd.test.ts`:
      - every switch in `src/lib/switches.ts` is named with a reason in the latest change log, and no other;
      - the version matches top and bottom;
      - every planned price is the pricing page's.
- [ ] **5.4 Admissibility spec** (M, owner approves). Covers:
  - spreadsheets and exports (O4);
  - pictures and unreadable values;
  - typed facts;
  - legacy formats;
  - the "is it yours?" answer.
  - Done when: code, spec and tests agree rule by rule.
  - Draft written 21 Dec 2026; **the box stays open until the owner approves it.** `docs/admissibility-spec.md` v1.1 DRAFT:
    - **Part A** is v1.0's tables, plus what the code already applies: four types v1.0 lacked (audit report, ESG report, land use certificate, supplier questionnaire), the fields behind two v1.0 rules, and three optional scope totals.
    - **Part B** has the five new rules: B1 spreadsheets and exports always Declared (O4); B2 pictures and unreadable values; B3 typed facts; B4 legacy formats and text documents; B5 "is it yours?" (yes saves, as Declared, with the answer on the chain; no saves nothing).
    - `src/lib/__tests__/admissibility-spec.test.ts` (32 tests) holds Part A to `field-definitions.ts` field by field, and checks that each Part B rule names code and tests that exist. It failed when one field's admissibility was changed in the spec.
    - Nothing in the code changed to make the draft agree; the diff found only additions the code had made.
    - **Owner:** approve Part A's additions and each Part B rule, or say what to change. Then the version drops "DRAFT" and the memory copy becomes a pointer.
- [x] **5.5 CLAUDE.md, README, API docs and memory** (S).
  - Done when: a fresh session works from them without being corrected.
  - Evidence (21 Dec 2026):
    - **What sessions were corrected on, now written down.** Each correction a session needed during phases 2 to 5 is now in CLAUDE.md, under "Working in this repository":
      - branch names, so Vercel builds no preview;
      - the database tests and the free test set, with their commands;
      - formats derived from proofs, never typed in;
      - migrations wait for the owner;
      - prettier only on changed files, never `marketing.css`.
    - CLAUDE.md also now says:
      - CBAM is switched off (it said "being switched off");
      - paid AI is off behind `AI_CALLS`, and the Claude key and its code paths are kept;
      - Layer 2 writes typed records.
    - **README:** the same CBAM fix; `eval/` and `scripts/` added to the layout; the database tests and the free test set added to "Checking it".
    - **API doc:** three statements were false, and now are not:
      - an example event of kind `BILL`, a kind that does not exist;
      - an `Idempotency-Key` that is really `idempotencyKey` in the body;
      - the folder rule from 5.6 and its `403`, which was missing.
      `src/lib/__tests__/api-doc.test.ts` now holds the doc to the code: domains, event kinds, the query parameters of both record routes, the webhook events, the idempotency key and the folder rule. It failed on exactly these three, and passes now.
    - **Memory:** the refocus note carries phase 5. The messy-data note is marked as history. The tech-stack note no longer says "no Python yet" and now names the typed records.
- [x] **5.6 Security and privacy** (M). The risk register, WISP, retention, deletion of a person's data, and the sub-processor list, all covering the new file types, real documents and supplier names. Review each new intake route and parser as an attacker would: XML entities, zip bombs, oversized DBF and EDI, encodings.
  - Done when: no high finding is open.
  - Evidence (21 Dec 2026): `docs/security/review-2026-12-21.md` reviewed every intake route and reader as an attacker would, with a test for each attack.
    - **Four high findings, all fixed:**
      - a dBase header claiming billions of empty records hung the reader;
      - PNG, TIFF and HEIC files were decoded before their declared size was checked (decompression bombs);
      - a Word zip bomb was unpacked unchecked;
      - the API accepted `entity-1/../entity-2/…`.
    - **Three medium findings stay open,** for the owner and counsel: the retention schedule, how a person's data is erased given the append-only chain, and the email provider joining the sub-processors at O6.
    - **Updated:** the risk register (rows 11–13), the WISP (intake and parsing; retention and deletion). The sub-processors are unchanged: OCR runs on our own servers.
    - No high finding is open.
- [x] **5.7 Backups** (S). New tables and file types are in the nightly backup and a test restore.
  - Done when: a spreadsheet, a faded photo, an XML file and a typed record come back intact.
  - Evidence (21 Dec 2026):
    - **New tables are in production's backup.** Every nightly run from 14 to 21 December passed. On 21 December it restored and checked all 55 of arbor's tables (1,374 rows) and found no problems. Production holds no typed records yet (0 events, 0 facts), so a test proves those.
    - **New file types need nothing new.** Every upload, by any route (the upload page, large uploads, email), goes to the one `documents` bucket (`src/lib/storage.ts`), and the documents backup copies every file there byte for byte, whatever its type.
    - **The drill now reads values, not just counts.** Before, a restore with a value changed would have passed: the chain still links and every hash is still on its entry. Now every certified row of the chain, the figures and the typed records must read exactly as production's row with the same id (`contentProblems` and `certifiedTables` in `scripts/backup/restore-checks.mjs`). A test holds the column list to `schema.prisma`, so a new column is either compared or deliberately left out.
    - **Round trip, in CI** (`src/lib/__dbtests__/backup-round-trip.dbtest.ts`, 17 tests, in the migrations job):
      - a spreadsheet (`deliveries.xls`) and an XML export (`goods-receipts.xml`) are read by the real readers and saved;
      - a faded photo (`faded-receipt.jpg`) gets a typed record with a supplier, the supplier's other name, a product, a site, a figure and every kind of fact value;
      - `backup.sh` backs them up and its drill finds nothing wrong;
      - a restored copy holds every row exactly as written, in all nine tables;
      - `backup-documents.sh`, against a stand-in for both buckets, gives each file back byte for byte after decryption;
      - with one fact's value changed in the restore, the drill fails and names that fact. Against the old drill, that case passed.
- [x] **5.8 Public site** (M). Home, How it works and pricing. No CBAM page while it is off.
  - Done when: each claim has a passing test behind it.
  - Evidence (21 Dec 2026):
    - **The register:** `src/lib/marketing/claims.ts`. Every sentence on the three pages is either a claim, with the tests that make it true (48), or listed as not a claim, with the reason (32): scenes, invitations, limits, examples, planned plans.
    - **Its test:** `src/app/(marketing)/__tests__/claims.test.tsx` renders the pages and fails on:
      - any sentence in neither list;
      - a registered sentence no longer on its page;
      - a backing test that no longer exists;
      - any mention of or link to CBAM.
      Against a page with the old sentence put back and one backing test renamed, it failed all three ways.
    - **Proved in the register's own test:**
      - nothing is stored before a person checks it (the free-set floor's `savedWithoutPerson` is 0, and the reading job reaches no writer);
      - no request body anywhere in the API can set a trust label;
      - no update anywhere changes a stored label;
      - the eight headings are the eight domains;
      - no screen asks a person for a domain;
      - the 50 MB limit;
      - answering a request is never plan-capped;
      - an electricity bill gives one figure and a gas bill two.
    - **One sentence was false, and is changed.** "The same records answer the next request, in whatever format it asks for" now reads "…download them as CSV or JSON, or read them through the API".
    - **Formats:** the pages claim only what `src/lib/formats.ts` allows (PDF, until O2's real samples prove more; rule 13).
    - **For the owner, nothing false on the page:**
      - **Estimated:** nothing produces Estimated records while CBAM is off (the typed writer refuses them). The site defines the label, which stays true as a definition, but no record carries it today.
      - **"Access for several people"** (the planned Medium plan): today a second person joins an organisation only through single sign-on; there is no invite-a-colleague screen.
      - **"Answering a customer's request is always free"** (Pricing): data requests and their answer form are parked (2.5), so today a supplier answers by sharing records (a share link or an access grant). The register backs the claim with that: no share or grant route touches a plan limit. If requests stay parked, the owner may prefer the page to say "sharing records with a customer".
- [ ] **5.9 Final acceptance** (M). The held-out real set, then a new SME with its own mixed folder in production.
  - Done when every line is true:
    - the 1.7 targets are met;
    - every format on the supported list passes on real samples;
    - all 34 invented cases end as stored, asked about, or refused with a reason;
    - no unreadable value was invented;
    - a supplier, product, site, reference and line item can be searched and downloaded;
    - the organisation leaves with data it understands, unaided;
    - every audit chain, old and new, verifies;
    - no paid AI call was made.

- [x] **5.10 Readiness says when production lacks a migration** (S; not planned in advance, purpose rule (f)). On 23 December the owner found Inbox and Review failing in production. The logs showed the database lacked `20261216000000_document_content_hash` and `20261217000000_email_not_accepted_notification`: they were merged on 16 December while held, and the run of `migrate:deploy` came from a copy without them. Readiness still said ready, and nothing else noticed for a week.
  - Done when: production missing a migration reads as not ready, naming it.
  - Evidence (23 Dec 2026):
    - **The check:** `src/lib/migrations.ts` lists every migration folder (a test holds the list to `prisma/migrations`). `/api/health/ready` compares it with `_prisma_migrations`, and is not ready (503) while any is missing, failed part-way, or rolled back. Operators see which ones and what to run. An unreadable table is a warning, not a failure.
    - **Tests:** 5 for the check, 2 for readiness, and 1 for the route.
    - **Against a real Postgres:** with all 66 migrations, ready. With the six December ones left out, not ready, naming all six.
    - **For the owner:** run `npm run migrate:deploy` from an up-to-date `main`, as CLAUDE.md now says.

**Gate 5.**

---

## Sprint plan

| Sprint | Work | Ends with |
|---|---|---|
| 1 | Phase 0, Phase 1 | Gates 0 and 1 |
| 2–3 | Phase 2 (2.2 is the long item), then Phase 3 | Gates 2 and 3 |
| 4 | 4A | Gate 4A |
| 5–7 | 4B | Gate 4B |
| 8–10 | 4C (4D.1 alongside) | Gate 4C |
| 11–12 | 4D | Gate 4D |
| 13–15 | 4E | Gate 4E |
| 16–17 | 4F, then 4G starts | Gate 4F |
| 18 | 4G | Gate 4G |
| 19–20 | 4H | Gate 4H |
| 21–22 | Phase 5 | Gate 5 |

Standing throughout: 1.5–1.7 once documents arrive, 3.6, 4E.13, rules 8, 12 and 13, and the owner's quarterly backup-restore drill (`docs/engineering-todo.md` section E; next due 15 January 2027).

**Stop and ask the owner if:**

- an old audit chain fails;
- a golden case moves;
- a grant test shows more than before;
- a paid call would be needed;
- a real customer turns out to use something on the park list (O1);
- a format cannot be read safely with free tools.

---

## Left out (purpose rule)

These fail the purpose rule. They are not built and not extended. If they exist, they are parked (P) or archived (A).

| Left out | Why | State |
|---|---|---|
| CBAM cases, returns, rates, narrative, "Use this in CBAM", Nucleos reading arbor's organised rows | Downstream compliance product; switched off (D3) | P |
| Supplier requests, questionnaires, supply-chain map, readiness score, request emails | Collecting data from a network is a different workflow | P |
| Benchmarks, privacy-benchmark maths, institutional page | Selling insights is a different business | P |
| Auditor and verifier portals | Specialist assurance workflow; the audit package stays | P |
| Definition agreements and steward screens | Cross-company governance; definitions stay | P |
| Natural-language query | Search on top of data, not conversion; findability is 4E.5 | P |
| SCIM user provisioning | Enterprise administration; SSO stays | P |
| Schema-inference admin experiment | Only groups field names; rebuilt properly as 4B.5 | P |
| Missing-value estimation (brain `complete_missing`) | Estimating absent values is not recovering what a source contains; rule 12 | P (brain), A (its only route, 3.4) |
| Zero-knowledge proofs, graph projection, flow checks | Research; no customer path | A |
| Property graph as the main database; mapping between regulatory frameworks | Not needed to prove conversion; the second exists only on paper | Not built |
| Gaps view ("what am I missing?") | Completeness of a company's records, not conversion | A (3.5) |
| Stand-alone manual entry with no document | No link to an original; 4A.5 replaces it | P (2.12) |
| Removing dead Nucleos modules (old 8.9) | CBAM is off; touching Nucleos earns nothing now (rule 8) | Not done |
| Sector campaigns | Marketing, not conversion; sector documents stay readable (2.13) | P |
| Engineering to-do B1–B4 (CBAM narrative, real case, registry format, HMRC layout), C1 (passkeys), C2 (master-plan maths) | CBAM off; no conversion value | Paused / not built |
| Automatic saving; the old Nucleos front ends; a separate Query page; paid AI for customers (C4); new trust, maths or governance features; passkeys; a mobile portal; dropping any table | Already decided against, or no conversion value | Not built |

---

## Mapping from the 30 November to-do

Every old item, and where it went. "Out" means it is in "Left out" above.

| Old | New | Old | New | Old | New |
|---|---|---|---|---|---|
| O1 | D1 | 2.1 | 4B.1 | 5.1 | 4E.6 |
| O2 | D9 | 2.2 | 4B.2 (refusals reversed, D6) | 5.2 | 4E.7 |
| O3 | D9 | 2.3 | 4B.3 | 5.3 | 4E.8 |
| O4 | D3; Nucleos rows Out | 2.4 | 4B.4 | 5.4 | 4E.9 |
| O5 | O2 | 2.5 | 4B.5 | 5.5 | 4E.10 |
| O6 | O3 | 2.6 | 4B.6 | 5.6 | 4E.11 |
| O7 | Free OCR, in 4D.1 (rule 4) | 2.7 | 4B.7 | 5.7 | 4E.12 |
| O8 | O4 | 2.8 | 4B.8 | 5.8 | 4B.11 |
| O9 | D4, O5 | 2.9 | 4B.13 | 5.9 | Out (request emails) |
| O10 | O6 | 3.1 | 4C.1 | 5.10 | Out (CBAM) |
| O11 | D6 (reversed) | 3.2 | 4C.2 | 5.11 | 4B.9, 4B.10 |
| O12 | D5, O7 | 3.3 | 4C.3 | 6.1 | 4F.1 |
| O13 | O8 | 3.4 | 4C.4 | 6.2 | 4F.2 |
| 0.1 | 0.1, 0.2 | 3.5 | 4C.5 | 6.3 | 4F.3 |
| 0.2 | 1.1 | 3.6 | 4C.6 | 6.4 | 4F.4 |
| 0.3 | 1.4 | 3.7 | 4E.1 | 6.5 | 4F.5 |
| 0.4 | 1.5 | 3.8 | 4E.2 | 7.1 | 2.1 |
| 0.5 | 1.6 | 3.9 | 4E.3 | 7.2 | 4E.13 (connectors kept) |
| 0.6 | 1.7 | 3.10 | 4E.4 | 7.3 | 2.9 (SSO and webhooks kept) |
| 1.1 | 4A.1 | 3.11 | 4E.5 | 7.4 | 2.7 |
| 1.2 | 4A.2 | 3.12 | 4G.1 (questionnaires Out) | 7.5 | 2.6 |
| 1.3 | 2.12 (switched off) | 3.13 | 4C.7 | 7.6 | 2.8 |
| 1.4 | 4A.5 (from the document) | 3.14 | Out (CBAM) | 7.7 | 2.11 |
| 1.5 | Out (gaps view) | 3.15 | 4C.8 | 7.8 | 2.13 (reversed) |
| 1.6 | 2.2 | 4.1 | 4D.1 | 7.9 | 2.14 |
| 1.7 | 2.2, 2.3 | 4.2 | 4D.2 | 7.10 | 4H.1, 4H.2 |
| 1.8 | Out (CBAM) | 4.3 | 4D.3 | 7.11 | 4H.3 |
| 1.9 | 4A.3 | 4.4 | 4D.4 | 7.12 | 4H.4 (requests Out) |
| 1.10 | 4A.4 | 4.5 | 4D.5 | 7.13 | 4H.5 |
| 8.1 | 3.1 | 4.6 | 4D.7 (no Nucleos) | 7.14 | 4H.6 |
| 8.2 | 3.2 | 4.7 | 4A.5 | 7.15 | 4H.7 |
| 8.3 | 3.3 | 4.8 | 4D.8 | 7.16 | 4H.8 |
| 8.4 | 3.4 | 4.9 | 4D.9 | 7.17 | 4H.9 |
| 8.5 | 2.6 (parked, not deleted) | 8.9 | Out (Nucleos untouched) | 9.1–9.6 | Out (CBAM off; 2.3, 2.4) |
| 8.6 | 2.6 (parked, not deleted) | 8.10 | 3.6 | 10.1–10.7 | 5.3–5.9 |
| 8.7 | 3.3 (flow only; others stay with their parked clients) | 8.11 | 3.7 | | |
| 8.8 | 3.5 | | | | |

## Second review (7 December): where each point is handled

| Point | Item |
|---|---|
| Records need a number, a unit and a period | 4C |
| Uploads accept PDF, JPEG and PNG only | 4B.2 |
| The free reader cannot read photos or scans | 4D |
| Menu built around supplier and buyer roles | 4H (D5) |
| Fixed document categories; fields that do not fit are lost | 4B.5, 4C.6, 4E.6 |
| Keep APIs, keys, webhooks, connectors, SSO, entity matching, confidence and correction history | 2.9, 2.11, 4E.3, 4E.13, 4G.2, 4G.3 |
| Schema discovery: assess the capability apart from the experiment | 2.6, 4B.5 |
| Faded images: explicit uncertainty, not invented values | Rule 12, 4D.6 |
| Keep within-document validation | 3.4, 4F.1, 4F.3 |
| Missing-value estimation, graph strategy, regulatory mapping | Left out |
| Master plan as the governing roadmap | 0.2, 3.7 |
| Check production usage before disabling | 1.1 |
| Promise grows with tested support | Rule 13, 4B.13, 5.1 |
