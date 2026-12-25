// The claims register for the public pages (refocus 5.8): every sentence on
// Home, How it works and Pricing is either a claim, with the tests that make it
// true, or listed as not a claim, with the reason. The register's own test
// (src/app/(marketing)/__tests__/claims.test.tsx) renders the pages and fails on
// any sentence in neither list, on a claim no longer on its page, and on a
// backing test that no longer exists. The full suite running those tests is
// what backs each claim; a few are proved in the register's test itself
// ("this file").
//
// Formats are not claimed here: what the site says Arbor reads comes from
// src/lib/formats.ts, which follows the proofs (refocus 5.1, rule 13).

export type Page = 'home' | 'how-it-works' | 'pricing'

export interface Backing {
  /** Repo-relative test file. "this file" means the register's own test. */
  file: string
  /** Words from the test's title. */
  test: string
}

export interface Claim {
  pages: Page[]
  /** The sentence, exactly as the page renders it. */
  says: string
  backedBy: Backing[]
}

export interface NotAClaim {
  pages: Page[]
  says: string
  why: string
}

const THIS = 'src/app/(marketing)/__tests__/claims.test.tsx'
const FORMATS = { file: 'src/lib/__tests__/formats.test.ts', test: 'promises no format that is not claimed' }
const SAVED_ONLY_BY_A_PERSON = [
  {
    file: 'src/lib/__tests__/messy-floor.test.ts',
    test: 'fails when anything was saved with no person involved',
  },
  { file: THIS, test: 'nothing is stored before a person checks it' },
]
const SOURCE_TEXT = [
  {
    file: 'src/lib/export/__tests__/csv-formatter.test.ts',
    test: 'names the record, its document, source text, confidence, tier',
  },
  {
    file: 'src/lib/review/__tests__/field-status.test.ts',
    test: 'nothing read, nothing typed: could not be read',
  },
]
const UNSURE_IS_SHOWN = [
  {
    file: 'src/lib/review/__tests__/review-policy.test.ts',
    test: 'counts every figure and anything else flagged',
  },
  {
    file: 'src/lib/confidence/__tests__/trust-display.test.ts',
    test: 'breaks the scanning pattern for low-confidence fields',
  },
]
const LABELS_TRAVEL = [
  { file: 'src/lib/export/__tests__/csv-formatter.test.ts', test: 'always includes trustTier in the output' },
  {
    file: 'src/lib/export/__tests__/xml-formatter.test.ts',
    test: 'always includes trustTier as an attribute on every Record element',
  },
  {
    file: 'src/app/api/records/export/__tests__/route.test.ts',
    test: 'exports every one of 10,000 records as CSV, with plain trust labels',
  },
  {
    file: 'src/app/api/v1/records/__tests__/route.test.ts',
    test: 'reads its own figures with trust labels in words',
  },
]
const SUPERSEDES = [
  {
    file: 'src/lib/layer2/__tests__/flag-resolution.test.ts',
    test: 'corrects a value: a Declared record supersedes the old one',
  },
]
const GRANTS = [
  { file: 'src/lib/__tests__/grant-scope.test.ts', test: 'covers a field the grant names' },
  { file: 'src/lib/__tests__/grant-scope.test.ts', test: 'rejects a record entirely after the grant period' },
  {
    file: 'src/lib/layer3/__tests__/grant-scope-single-source.test.ts',
    test: 'no read path re-implements the grant rule',
  },
]
const VERIFIED = [
  {
    file: 'src/lib/layer2/__tests__/certification-policy.test.ts',
    test: 'is Verified for a complete, actual-read bill',
  },
]
const DECLARED = [
  {
    file: 'src/lib/layer2/__tests__/certification-policy.test.ts',
    test: 'is Declared for a scan where the person typed everything',
  },
  {
    file: 'src/lib/layer2/__tests__/certification-policy.test.ts',
    test: 'is Declared when the extraction missed a compulsory field and nobody supplied it',
  },
  { file: THIS, test: 'no request can choose a label' },
]
const ESTIMATED = [
  {
    file: 'src/lib/__tests__/tier-label.test.ts',
    test: 'supplier (plain) shows only the plain-English label',
  },
  {
    file: 'src/lib/layer2/__tests__/typed-writer.test.ts',
    test: 'Estimated, which nothing in typed records produces',
  },
]
const AUDIT_CHAIN = [
  { file: 'src/lib/layer2/__tests__/audit-chain.test.ts', test: 'rejects an altered value' },
  {
    file: 'src/lib/layer2/__tests__/audit-chain.test.ts',
    test: 'rejects a broken link even when every hash is individually valid',
  },
]
const INVITATION = [
  { file: 'src/lib/__tests__/signup-access.test.ts', test: 'refuses a missing or wrong code' },
  {
    file: 'src/lib/__tests__/signup-access.test.ts',
    test: 'is closed when no codes are configured and signup is not open',
  },
]
const PLAN_LIMITS = 'src/lib/__tests__/plan-limits.test.ts'

export const CLAIMS: Claim[] = [
  // ── Home ────────────────────────────────────────────────────────────────
  {
    pages: ['home'],
    says: 'arbor reads the figures in your PDFs, shows the words each one was read from, and keeps them ready to share when a customer asks.',
    backedBy: [FORMATS, ...SOURCE_TEXT, ...LABELS_TRAVEL],
  },
  {
    pages: ['home'],
    says: 'With arbor, the second request starts from the figure already on file, beside the bill it was read from and a label saying how well it is backed.',
    backedBy: [...SOURCE_TEXT, ...LABELS_TRAVEL],
  },
  {
    pages: ['home'],
    says: 'Anything arbor is unsure of waits for you to check it, and every figure keeps its label when you share it.',
    backedBy: [...UNSURE_IS_SHOWN, ...SAVED_ONLY_BY_A_PERSON, ...LABELS_TRAVEL],
  },
  {
    pages: ['home'],
    says: 'Upload supported bills, invoices, production logs and other operational documents.',
    backedBy: [{ file: THIS, test: 'the document kinds the pages name can be uploaded' }],
  },
  {
    pages: ['home'],
    says: 'arbor reads the fields and shows where each came from.',
    backedBy: SOURCE_TEXT,
  },
  {
    pages: ['home'],
    says: 'Nothing is stored until you have checked it, and anything it was unsure of is pointed out.',
    backedBy: [...SAVED_ONLY_BY_A_PERSON, ...UNSURE_IS_SHOWN],
  },
  {
    pages: ['home'],
    says: 'Each figure carries a label for the evidence behind it, and keeps its source and correction history.',
    backedBy: [...VERIFIED, ...SOURCE_TEXT, ...SUPERSEDES],
  },
  {
    pages: ['home'],
    says: 'Give customers access to the records they need, with the evidence labels attached.',
    backedBy: [...GRANTS, ...LABELS_TRAVEL],
  },
  {
    pages: ['home'],
    says: 'Each label says what sits behind a figure: its source and whether it was reviewed.',
    backedBy: [...VERIFIED, ...DECLARED],
  },
  {
    pages: ['home', 'how-it-works'],
    says: 'Read from a source document and confirmed through review.',
    backedBy: VERIFIED,
  },
  {
    pages: ['home'],
    says: 'Entered or imported by you, or read from a document without meeting the Verified requirements.',
    backedBy: DECLARED,
  },
  {
    pages: ['how-it-works'],
    says: 'Entered or imported by you, or read from a document without meeting the Verified requirements.',
    backedBy: DECLARED,
  },
  {
    pages: ['home', 'how-it-works'],
    says: 'A published reference value used where no measured figure exists, with its source cited.',
    backedBy: ESTIMATED,
  },
  {
    pages: ['home'],
    says: 'Check anything arbor is unsure of, correct what is wrong, and share records when a customer asks.',
    backedBy: [...UNSURE_IS_SHOWN, ...SUPERSEDES, ...GRANTS],
  },
  { pages: ['home'], says: 'Suppliers share their records with you directly.', backedBy: GRANTS },
  {
    pages: ['home'],
    says: 'For each record they share, you see whether it was read from a document, declared or estimated.',
    backedBy: [...GRANTS, ...LABELS_TRAVEL],
  },
  {
    pages: ['home'],
    says: 'arbor files every figure under one of eight headings, so you can find it again.',
    backedBy: [{ file: THIS, test: 'the eight headings are the eight domains' }],
  },
  {
    pages: ['home'],
    says: 'You never sort anything yourself.',
    backedBy: [{ file: THIS, test: 'no screen asks a person for a domain' }],
  },
  { pages: ['home'], says: 'Pilot access is by invitation.', backedBy: INVITATION },

  // ── How it works ────────────────────────────────────────────────────────
  {
    pages: ['how-it-works'],
    says: 'arbor reads the document, you check what it found, and the figure is kept with its label and the words it was read from, ready for any customer you choose to share it with.',
    backedBy: [...SAVED_ONLY_BY_A_PERSON, ...SOURCE_TEXT, ...GRANTS],
  },
  {
    pages: ['how-it-works'],
    says: 'Choose what kind of document it is and upload it, up to 50 MB.',
    backedBy: [
      {
        file: 'src/lib/upload/__tests__/client-upload.test.ts',
        test: 'refuses a file over the limit without sending anything',
      },
      { file: THIS, test: 'the upload limit is 50 MB' },
    ],
  },
  { pages: ['how-it-works'], says: 'arbor reads a PDF that carries its own text.', backedBy: [FORMATS] },
  {
    pages: ['how-it-works'],
    says: 'arbor finds the figures, keeps the words each was read from, and marks anything it is unsure of, or any page it could not read, for you to check.',
    backedBy: [...SOURCE_TEXT, ...UNSURE_IS_SHOWN],
  },
  { pages: ['how-it-works'], says: 'Each field shows the text it was read from.', backedBy: SOURCE_TEXT },
  {
    pages: ['how-it-works'],
    says: 'A figure arbor could not find is left empty, and a figure you type in is saved as Declared.',
    backedBy: [
      {
        file: 'src/lib/review/__tests__/field-status.test.ts',
        test: 'nothing read, nothing typed: could not be read',
      },
      ...DECLARED,
    ],
  },
  {
    pages: ['how-it-works'],
    says: 'Nothing is saved until you have checked it.',
    backedBy: SAVED_ONLY_BY_A_PERSON,
  },
  {
    pages: ['how-it-works'],
    says: 'The label each figure gets follows fixed rules; nobody picks it.',
    backedBy: [...VERIFIED, ...DECLARED],
  },
  {
    pages: ['how-it-works'],
    says: 'When a figure is corrected, a new record supersedes the earlier one.',
    backedBy: SUPERSEDES,
  },
  {
    pages: ['how-it-works'],
    says: 'The change history remains available within the account’s retention rules.',
    backedBy: [...SUPERSEDES, { file: THIS, test: 'a label is never changed in place' }],
  },
  {
    pages: ['how-it-works'],
    says: 'A buyer sees the records you give them access to, with each label and source.',
    backedBy: [...GRANTS, ...LABELS_TRAVEL],
  },
  {
    pages: ['how-it-works'],
    says: 'The same records answer the next request: download them as CSV or JSON, or read them through the API.',
    backedBy: [
      { file: 'src/app/api/records/export/__tests__/route.test.ts', test: 'exports JSON in full too' },
      {
        file: 'src/app/api/records/export/__tests__/route.test.ts',
        test: 'refuses a format it does not offer',
      },
      {
        file: 'src/app/api/v1/records/__tests__/route.test.ts',
        test: 'reads its own figures with trust labels in words',
      },
    ],
  },
  {
    pages: ['how-it-works'],
    says: 'Labels travel with every record arbor shares or exports.',
    backedBy: LABELS_TRAVEL,
  },
  {
    pages: ['how-it-works'],
    says: 'The label belongs to the record and can change only through a new qualifying record, such as after further evidence and review.',
    backedBy: [...SUPERSEDES, { file: THIS, test: 'a label is never changed in place' }],
  },
  { pages: ['how-it-works'], says: 'It is not a user-selected badge.', backedBy: DECLARED },
  { pages: ['how-it-works'], says: 'It can still link to its source.', backedBy: SOURCE_TEXT },
  {
    pages: ['how-it-works'],
    says: 'If a figure needs correction, arbor creates a new record that supersedes it.',
    backedBy: SUPERSEDES,
  },
  {
    pages: ['how-it-works'],
    says: 'You can see the current value and every earlier one.',
    backedBy: [...SUPERSEDES, { file: THIS, test: 'a label is never changed in place' }],
  },
  {
    pages: ['how-it-works'],
    says: 'An HMAC audit chain links stored records, so a change to a historical record is detected when the chain is checked.',
    backedBy: AUDIT_CHAIN,
  },
  {
    pages: ['how-it-works'],
    says: 'Audit packages carry their own inclusion proofs.',
    backedBy: [
      {
        file: 'src/lib/audit-package/__tests__/generator.test.ts',
        test: 'emits one inclusion proof per record that recomputes to the root',
      },
    ],
  },

  // ── Pricing ─────────────────────────────────────────────────────────────
  {
    pages: ['pricing'],
    says: 'Access is by invitation, and terms are agreed with each organisation.',
    backedBy: INVITATION,
  },
  {
    pages: ['pricing'],
    says: 'Answering a customer’s request is always free and does not count towards these limits.',
    backedBy: [
      {
        file: 'src/app/(marketing)/pricing/__tests__/page.test.tsx',
        test: 'says answering a customer’s request is always free',
      },
      { file: THIS, test: 'answering a customer, by sharing records, is never capped' },
    ],
  },
  {
    pages: ['pricing'],
    says: 'Answer any number of customer requests, for as long as you like.',
    backedBy: [{ file: THIS, test: 'answering a customer, by sharing records, is never capped' }],
  },
  {
    pages: ['pricing'],
    says: 'Buyer capacity is counted by distinct connected supplier organisations, not by the number of records they share with you.',
    backedBy: [
      { file: PLAN_LIMITS, test: 'an existing connection is always allowed' },
      { file: PLAN_LIMITS, test: 'a new connection is blocked at the cap' },
    ],
  },
  {
    pages: ['pricing'],
    says: 'An active record is a current stored figure.',
    backedBy: [{ file: PLAN_LIMITS, test: 'blocks when the batch would exceed the cap' }],
  },
  {
    pages: ['pricing'],
    says: 'An electricity bill gives one, the electricity used; a gas bill can give more, such as kilowatt hours and cubic metres, so one document may use more than one record slot.',
    backedBy: [{ file: THIS, test: 'an electricity bill gives one figure, a gas bill can give two' }],
  },
  {
    pages: ['pricing'],
    says: 'When a correction supersedes a figure, the previous version is no longer active.',
    backedBy: SUPERSEDES,
  },
  {
    pages: ['pricing'],
    says: 'Upload limits count documents submitted in a calendar month.',
    backedBy: [{ file: PLAN_LIMITS, test: 'MICRO allows under the monthly cap and blocks at it' }],
  },
  {
    pages: ['pricing'],
    says: 'Where a plan limit applies, arbor blocks a new upload or record write that would exceed it; the existing records remain available.',
    backedBy: [
      { file: PLAN_LIMITS, test: 'MICRO allows under the monthly cap and blocks at it' },
      { file: PLAN_LIMITS, test: 'blocks when the batch would exceed the cap' },
    ],
  },
]

const WHY_SCENARIO = 'a scene the reader will recognise, not something arbor does'
const WHY_INVITATION = 'an invitation to get in touch'
const WHY_LIMIT = 'states what arbor does not claim; it promises nothing'
const WHY_PLANNED = 'a planned plan: the page says above that none can be bought yet'
const WHY_EXAMPLE = 'labels an illustrative example'

export const NOT_CLAIMS: NotAClaim[] = [
  {
    pages: ['home'],
    says: 'Upload the bills, invoices and production logs you already have.',
    why: 'an invitation; which documents are read is the next sentence, a claim',
  },
  {
    pages: ['home'],
    says: 'A customer asks for last quarter’s electricity use.',
    why: WHY_SCENARIO,
  },
  {
    pages: ['home'],
    says: 'Your team finds the bill, copies the figure into a questionnaire and sends it.',
    why: WHY_SCENARIO,
  },
  {
    pages: ['home'],
    says: 'Months later, another customer asks for the same period in a different format.',
    why: WHY_SCENARIO,
  },
  { pages: ['home'], says: 'Your team checks it and sends it.', why: WHY_SCENARIO },
  { pages: ['home'], says: 'What labels don’t claim.', why: 'a link to the limits' },
  { pages: ['home'], says: 'Upload the documents you already keep.', why: WHY_INVITATION },
  { pages: ['home'], says: 'Which figures arbor can read depends on the document.', why: WHY_LIMIT },
  {
    pages: ['home'],
    says: 'Tell us which documents you keep and which requests you get.',
    why: WHY_INVITATION,
  },
  {
    pages: ['how-it-works'],
    says: 'Electricity bills, freight invoices and production logs are typical examples.',
    why: 'examples of the kinds the claim before it names; each is an upload kind (checked with that claim)',
  },
  { pages: ['how-it-works'], says: 'Illustrative example', why: WHY_EXAMPLE },
  {
    pages: ['how-it-works'],
    says: 'Current. Read from the April statement and confirmed on review.',
    why: WHY_EXAMPLE,
  },
  {
    pages: ['how-it-works'],
    says: 'Replaced, and kept in the history. Entered by hand before the statement was uploaded.',
    why: WHY_EXAMPLE,
  },
  {
    pages: ['how-it-works'],
    says: 'A label describes the evidence and review behind a figure.',
    why: WHY_LIMIT,
  },
  { pages: ['how-it-works'], says: 'It is not an audit of the activity the figure records.', why: WHY_LIMIT },
  {
    pages: ['how-it-works'],
    says: 'A confidence score says how clearly a field was read, not whether the figure is true.',
    why: WHY_LIMIT,
  },
  {
    pages: ['how-it-works'],
    says: 'A supported document type does not mean every figure in it is read.',
    why: WHY_LIMIT,
  },
  {
    pages: ['how-it-works'],
    says: 'The audit chain detects changes to records inside arbor.',
    why: 'the limit to the audit-chain claim, which is backed',
  },
  { pages: ['how-it-works'], says: 'It cannot show that a source document was accurate.', why: WHY_LIMIT },
  {
    pages: ['how-it-works'],
    says: 'Labels travel with arbor’s exports, but a copy changed after download is outside arbor’s control.',
    why: WHY_LIMIT,
  },
  {
    pages: ['how-it-works'],
    says: 'Tell us what you need to extract and which requests you need to answer.',
    why: WHY_INVITATION,
  },
  {
    pages: ['how-it-works'],
    says: 'We can discuss pilot access and supported workflows.',
    why: WHY_INVITATION,
  },
  {
    pages: ['pricing'],
    says: 'arbor is in a private pilot.',
    why: 'the state of the business, stated with the invitation rule',
  },
  {
    pages: ['pricing'],
    says: 'The plans below are what we expect to offer once the pilot ends; none of them can be bought yet.',
    why: 'says the plans are planned',
  },
  {
    pages: ['pricing'],
    says: 'A paid plan is for keeping your own documents and records.',
    why: WHY_PLANNED,
  },
  { pages: ['pricing'], says: 'For companies with under 10 employees.', why: WHY_PLANNED },
  { pages: ['pricing'], says: 'For companies with 10–49 employees.', why: WHY_PLANNED },
  {
    pages: ['pricing'],
    says: 'For companies with 50–249 employees, with access for several people.',
    why: `${WHY_PLANNED}. Today a second person joins an organisation only through single sign-on`,
  },
  { pages: ['pricing'], says: 'Begin requesting and reviewing supplier records.', why: WHY_PLANNED },
  { pages: ['pricing'], says: 'Work across a wider supplier portfolio.', why: WHY_PLANNED },
  {
    pages: ['pricing'],
    says: 'Discuss larger-scale supplier access and integration needs.',
    why: WHY_PLANNED,
  },
  {
    pages: ['pricing'],
    says: 'Say whether you answer data requests or send them, and we will agree pilot terms with you.',
    why: WHY_INVITATION,
  },
]
