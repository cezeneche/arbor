# Marketing site — to-do

Started 30 September 2026. Decisions: CBAM is a **second audience** with its own page (the home page stays the operational-data offer); the **marketing site is exempt** from the product's type and colour rules, with its own tokens in `marketing.css`.

## A. CBAM for importers (second audience)

- [x] A1. Commit the existing marketing work unchanged to a branch, so later changes are reviewable on their own.
- [x] A2. Write a CBAM page for importers at `/cbam-compliance` (`/cbam` is the product's own route). Every claim checked against the code:
  - the problem, with its dates (UK charges from 1 January 2027, first return due 31 May 2028; EU declarations);
  - what Arbor prepares: UK return figures and document, EU declaration file. It prepares; it does not submit;
  - collecting supplier emissions data (supplier form, published defaults when none);
  - verification statements, carbon price relief, "Why this number?", supplier history, audit narrative;
  - boundaries: HMRC-published rates, relief counted only with a verifier's statement, drafts to review before filing.
- [x] A3. Link it: main navigation, footer, and a short band on the home page pointing importers to it.
- [x] A4. Pricing: an importer section. Pilot terms only; no invented prices. **Owner decision needed** if a price is to be shown.
- [x] A5. Request form and admin review: add "importer" as an audience.
- [x] A6. About: replace the hedged CBAM line with a plain statement and a link.

### CBAM page claims (checked 30 September 2026)

- UK: charges from 1 January 2027; first accounting period is 2027; registration by 31 January 2028 for the first year; first return and payment due 31 May 2028; quarterly from 2028. Source: GOV.UK, *CBAM policy summary* and *Work out the date you'll need to register*.
- EU: more than 50 tonnes a year requires authorised declarant status; annual declaration. Source: European Commission, *CBAM definitive regime*. The Commission pages checked state no declaration deadline, so the page gives none; the Nucleos reference note's 31 August 2027 was not confirmed.
- HMRC's registration threshold is mentioned but not quoted; confirm the figure before stating it.
- Product claims (return formats, supplier form, defaults, verification, relief rule and cap, "Why this number?", supplier history, audit narrative) match the product as of PRs #122–#127. Pinned by `src/app/(marketing)/cbam-compliance/__tests__/page.test.tsx`.
- **Product fix, not marketing:** the product's jurisdiction text (`src/lib/nucleos/jurisdiction.ts`) says EU importers lodge a *quarterly* declaration and that *both* direct and indirect emissions count. The definitive regime uses an annual declaration, and indirect emissions count only for some sectors. Correct it separately.

## B. Tone

- [x] B1. Gather the repeated caveats (what labels, extraction and exports do not prove) into one clear section on How it works; keep the legal detail in the legal pages. Trim repeats on Home, How it works, Pricing and Security.
- [x] B2. Home hero example: lead with a record that shows the product at its best, and keep the explanation honest.
- [x] B3. Re-read every page for defensive phrasing; keep every fact that the claims register requires.
  - Caveats now live once, in "What labels and checks don't claim" on How it works (`#limits`); Home and About link to it. Each fact from claims C04–C10 and C27 is kept there or in the step text.
  - The example record is now Verified (read from its source and confirmed on review), with the honest explanation behind "View source".
  - Security keeps its precision for procurement readers; two phrasings softened, no claims changed.

## C. Design rules

- [x] C1. Record the marketing-site exemption in `CLAUDE.md`.
- [x] C2. Turn the scattered colour values in `marketing.css` into `--mk-` tokens defined once.
- [x] C3. Admin enquiry page and its nav link: design-system tokens and weights only (they are product screens).
  - `marketing.css`: about 70 one-off colour values reduced to 31 named `--mk-` tokens defined once. Each value was mapped to its nearest token; the largest shift is 19 on a 0–441 RGB distance (a muted grey), and merged greys move darker, not lighter. Needs a visual check (D6).
  - The operator link is now an ordinary `getNavLinks` entry, tested, with the same styling and active state as other links.

## D. Publishing blockers

- [x] D1. **Owner:** authoritative company name, number, registered address and ICO position.
  - 30 September 2026: the owner confirmed the organisation is **arbor**. The legal pages now name it. Company number, registered address and ICO position stay pending until launch (owner's decision).
- [ ] D2. **Owner:** confirm `arbor.io` is owned and `hello@`, `legal@` and `security@` inboxes exist, or choose the addresses to use (used in 27 places).
  - 30 September 2026: the owner confirmed these are placeholders with no real inboxes yet; they are deferred to launch. Until then the pilot request form is the only working way to reach arbor.
- [x] D3. Alert on new enquiries (Slack message per pilot/institutional enquiry).
  - Built: `src/lib/marketing/enquiry-alert.ts`. Sends only the organisation, the kind of enquiry and a link to `/admin/enquiries`. Never fails the enquiry.
  - Live: the owner set **`ENQUIRY_SLACK_WEBHOOK_URL`** on Arbor production and redeployed on 30 September 2026. A labelled test enquiry returned 201 and was then marked closed.
  - The **arbor ops team** handles the queue.
- [ ] D4. **Owner + counsel:** retention schedule, then legal review of Privacy, Terms and DPA.
  - Done: Slack is added to `src/lib/legal/subprocessors.ts` with its DPA link. The rest of D4 is deferred to launch (owner's decision).
- [x] D5. Apply the pilot-enquiry migration to production before the form goes live.
  - Done 30 September 2026: `20260929000000_pilot_enquiry` was applied to production before PR #128 merged, and a labelled test enquiry was saved (201) the same day.
- [ ] D6. Full check before publishing: build, every page at phone to desktop widths, keyboard pass, form submission against a non-production database.
  - Done 30 September 2026:
    - 2208 tests pass and TypeScript is clean.
    - The default `npm run build` (Turbopack) passes; `/cbam-compliance` is prerendered as static.
    - The built site returned 200 for all 13 public pages, and redirected signed-out visitors from `/cbam` and `/admin/enquiries` to `/login`.
    - Rendered HTML confirmed the CBAM nav link, the home band, the Verified example, `#limits`, the CBAM page's dates and boundary, the importer request page, and the Pricing and About changes.
  - Still open: visual review at 320/390/768/1024/desktop (the new colour tokens especially), keyboard and screen-reader pass, and a form submission against a **non-production** database. Local `.env` points at production, so don't submit forms from a local server.

## G. Generic-design audit (28 November 2026)

- [x] G1. Rendering faults: headings with no weight, Verified and Estimated labels alike, invisible inline links, missing list bullets, CBAM hero buttons, pricing paragraph and button gaps.
- [x] G2. One system in `marketing.css`: Libre Franklin for the site, IBM Plex Mono only for words and figures quoted from a document and for code; eight type sizes, two corners, one shadow, one spacing scale. Institutional, the header, the footer and the legal pages use it. Pinned by `src/app/(marketing)/__tests__/marketing-css.test.ts`.
- [x] G3. Pricing follows PRD section 22 (owner's decision). Capacities come from `PLAN_LIMITS`, now 25 and 100 suppliers. The stored tiers keep their names: GROWTH is sold as Medium, BUSINESS as Growth.
- [x] G4. Composition: the product example fills the home opening; CBAM has its own (`CbamExample`, one goods line with the words behind each figure) and How it works shows a corrected record (`CorrectionExample`). Principles and CBAM evidence are plain text, the labels are rows, the CBAM band is a strip, plan highlights are gone, and no page has more than three small-capital labels. Pinned by `composition.test.ts`.
- [ ] G5. **Owner:** About names no people, company facts or place. Supply what may be published.
