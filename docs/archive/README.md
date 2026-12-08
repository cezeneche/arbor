# Archived plans

Working plans from earlier build phases, kept for the record of what was
decided and why. They are not maintained and do not describe the current
system — for that, see the [README](../../README.md), [CLAUDE.md](../../CLAUDE.md),
[DEPLOYMENT.md](../DEPLOYMENT.md) and [INTEGRATION-ROLLOUT.md](../INTEGRATION-ROLLOUT.md).

| File | What it was |
|---|---|
| IMPLEMENTATION_PLAN.md | Foundation build plan (v2.0) |
| GAP_IMPLEMENTATION_PLAN.md | Gap-closing plan, companion to the above |
| SME_VISION_IMPLEMENTATION_PLAN.md | SME-facing product plan |
| MARKETING_UPDATE_PLAN.md | Marketing site reconciliation |
| PROD_FIX.md | July 2026 production hardening |
| SECURITY_FIX_PLAN.md | Security review remediation (complete) |
| MASTER_PLAN.md | The "12 upgrades" defensibility plan; research record since 7 Dec 2026, moved here in refocus 3.7 |
| refocus-todo-2026-11-30.md | First refocus to-do (30 Nov 2026), replaced on 7 Dec 2026 by [refocus-todo.md](../refocus-todo.md); every item is mapped there |

## Parked features

Switched off, code kept, data kept. Filled in by refocus to-do item 2.15: each switch, what it covers, and how to turn it back on.

Every parked feature is an entry in `src/lib/switches.ts`. To turn one back on, add its name to `ARBOR_FEATURES_ON` (comma-separated) in the deployment's environment, plus anything listed under "Also".

| Name | Item | What it covers | Also, to turn back on |
|---|---|---|---|
| `cbam` | 2.3 | CBAM cases and returns (`/cbam`, `/api/cbam`), the supplier emissions form (`/supplier`, `/api/supplier-form`), the case handoff sweep (`/api/cron/cbam-handoffs`), the CBAM settings, and the CBAM declaration upload type. Readiness and the production settings no longer need Nucleos. Customs declarations and supplier invoices are still read (by Arbor, 2.2) and saved; no case is opened. | Re-add the `cbam-handoffs` cron to `vercel.json` (07:00 UTC) and recreate its Sentry monitor. Set `NUCLEOS_URL` and a Nucleos credential, and un-pause the Nucleos deployment (O9). Re-enable `.github/workflows/hmrc-rates.yml` and bring the rates up to date. While switched on, Nucleos reads these documents again. |
| `confidence-learning` | 2.11 | The nightly calibration (`/api/cron/calibrate`) and accuracy (`/api/cron/accuracy`) jobs | Re-add both crons to `vercel.json` (03:00 and 03:30 UTC). Their Sentry monitors (`cron-calibrate`, `cron-accuracy`) were muted or deleted when parked; recreate them. |
| `manual-entry` | 2.12 | `POST /api/records/manual`: a figure typed in with no document | Nothing else. Before turning it back on, fix what the 30 Nov to-do item 1.3 found: it accepts any field name, a domain chosen by the caller and a negative quantity, and writes beside existing records without asking. |
| `nl-query` | 2.10 | `POST /api/query/nl` and the query panel on Records | Nothing else: the panel reappears when the switch is on. With AI off it answers by keywords only. |
| `scim` | 2.9 | `POST /api/workos/scim`: WorkOS Directory Sync creating and deactivating users. Single sign-on stays on. | Turn the Directory Sync webhook back on in WorkOS (it was disabled when parked, so WorkOS stopped retrying). While parked, removing someone from a customer's directory does **not** remove their Arbor access; an administrator deactivates them in Arbor. |
| `assurance-portals` | 2.7 | The auditor portal (`/auditor`), the verifier portal (`/verifier`, `/api/verifier`), and the operator routes that grant access to them | Nothing else. The audit package, each organisation's audit chain and `/verify-merkle` stayed on throughout. Production had no auditor access and no verification assignments when parked. |
| `definition-agreements` | 2.8 | Agreeing a figure's wording with another company (`/api/definitions/agreements`), and the steward screen (`/settings/stewards`, `/api/stewards`) | Nothing else. `/definitions` still shows what every figure means; its agreement buttons return with the switch. Flags still route to an admin when no steward is named, and the escalation job kept running. Production had no agreements and no stewards when parked. |
| `benchmarks` | 2.6 | Sector benchmarks (`/benchmarks`, `/api/benchmarks`, the Benchmarks view on Records), their privacy maths (`/api/admin/benchmarks`), the consent routes and toggle, and the institutional enquiry page (`/institutional`, `/api/institutional`) | Nothing else: the toggle (now in Settings only, moved off the API-keys page), the Records view, the footer link and the sitemap entry return with the switch. The one stored consent was left as given. |
| `schema-inference` | 2.6 | `/api/admin/schema-inference`, which groups field names across documents | Nothing else. Discovering the shape of unfamiliar data is rebuilt as 4B.5; prefer that. |
| `buyer-network` | 2.5 | Data requests (`/requests`, `/api/requests`), request emails (`/inbound-requests`, the `parse-inbound-request` job; emails to `requests-<token>@` are accepted and dropped with `switchedOff`), questionnaires, the supply-chain page and its readiness score, and the request form a supplier fills in (`/submit`) | Nothing else: the Requests and Suppliers menu entries return (Sharing goes back inside Requests), as do the upload page's request hint and requests on Home. Share links, grants, revoke and `/api/v1` stayed on throughout. Production had no requests, inbound requests, shares or grants when parked. |

## Archived code

Removed from the code, restorable from the tag `pre-refocus-2026-12` with `git checkout pre-refocus-2026-12 -- <paths>`. Filled in by refocus to-do item 3.8.

Database tables were never dropped (refocus 3.6): `GraphNode`, `GraphEdge`, `DpBenchmarkRelease` and every parked feature's tables stay in the schema and the database.

| Group | Item | PR | Paths |
|---|---|---|---|
| Zero-knowledge proofs | 3.1 | #266 | `src/lib/zk`, `src/app/api/admin/zk` |
| Supply-chain graph projection | 3.2 | #267 | `src/lib/graph`, `src/app/api/admin/graph`, `src/app/api/cron/project-graph` |
| Flow checks | 3.3 | #268, #272 | `src/lib/flow`, `src/lib/brain/flow-client.ts`, `src/app/api/admin/flow`, `brain/app/flow.py`, `brain/tests/test_flow.py` (and the flow parts of `src/lib/brain/types.ts`, `brain/app/main.py`, `brain/app/models.py`) |
| Constraint scan route | 3.4 | #269 | `src/app/api/admin/constraints` |
| Unused dashboard parts and the coverage grid | 3.5 | #270 | `src/components/overview/AttentionBlock.tsx`, `src/components/overview/ProvenanceBar.tsx`, `src/components/overview/SetupChecklist.tsx`, `src/components/overview/CoverageMatrix.tsx`, `src/lib/layer3/overview-attention.ts`, `src/lib/layer3/overview-totals.ts`, `src/lib/layer3/coverage-matrix.ts` |
| The master plan (a document, moved not removed) | 3.7 | #271 | now `docs/archive/MASTER_PLAN.md` |

To restore a group, check its paths out from the tag, then restore any shared file's removed part by hand from the same tag (for example `git show pre-refocus-2026-12:brain/app/main.py`).
