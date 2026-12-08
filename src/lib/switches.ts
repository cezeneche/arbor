// The one list of parked features (refocus to-do 2.1).
//
// A parked feature does not serve Arbor's purpose (CLAUDE.md, the purpose rule),
// so it is switched off with its code and data kept. Off is enforced on the
// server, not only hidden:
//   - its pages and API routes, crons included, are refused by the proxy;
//   - its Inngest functions are not served, so its background jobs stop;
//   - its menu links are hidden.
// Its data stays untouched.
//
// To turn one back on, name it in ARBOR_FEATURES_ON (comma-separated) for the
// deployment, e.g. ARBOR_FEATURES_ON=buyer-network. Each entry, and how to turn
// it back on, is also recorded in docs/archive/README.md.
//
// Pure and dependency-free, so the proxy, server pages and browser code (the
// menu) can all read it. The proxy's response lives in switches-proxy.ts.

export type ParkedFeature = {
  /** The name to put in ARBOR_FEATURES_ON. Lower case, hyphens. */
  name: string
  /** What it is, in a sentence. */
  what: string
  /** Path prefixes, matched on whole segments (`*` for one segment): pages, API routes and crons. */
  paths: string[]
  /** Inngest function ids. */
  jobs: string[]
}

/** Every parked feature. Refocus to-do items 2.3 and 2.5–2.12 add entries. */
export const PARKED: readonly ParkedFeature[] = [
  {
    // 2.3. CBAM cases, returns, relief, the supplier emissions form, the case
    // handoff sweep, and the CBAM settings. A downstream compliance product,
    // switched off entirely by the owner (D3). Customs declarations and supplier
    // invoices are still read and saved, by Arbor (2.2); no case is opened.
    name: 'cbam',
    what: 'CBAM cases and returns, the supplier emissions form, and the CBAM settings',
    paths: [
      '/cbam',
      '/api/cbam',
      '/supplier',
      '/api/supplier-form',
      '/api/cron/cbam-handoffs',
      '/api/settings/cbam-section',
      '/api/settings/cbam-jurisdiction',
      // The public page that sells it (2.14).
      '/cbam-compliance',
    ],
    jobs: [],
  },
  {
    // 2.11. Fits confidence to people's corrections; ran every night on no data
    // while AI is off. Corrections are still recorded at confirm, as the future
    // training data. To turn back on, also re-add both crons to vercel.json.
    name: 'confidence-learning',
    what: 'The nightly calibration and accuracy jobs, which fit confidence scores to corrections',
    paths: ['/api/cron/calibrate', '/api/cron/accuracy'],
    jobs: [],
  },
  {
    // 2.12. Writes a record with no document behind it, beside existing records
    // and without asking, so it breaks the link to an original. Production had
    // no manual records and no API keys. Typing values in from a document
    // returns as 4A.5.
    name: 'manual-entry',
    what: 'Typing a figure in with no document behind it (POST /api/records/manual)',
    paths: ['/api/records/manual'],
    jobs: [],
  },
  {
    // 2.10. Questions asked of the records in plain words. Search on top of the
    // data rather than conversion; findability returns as 4E.5. The Records
    // page hides its query panel while this is parked.
    name: 'nl-query',
    what: 'Asking questions of the records in plain words (the query panel on Records)',
    paths: ['/api/query/nl'],
    jobs: [],
  },
  {
    // 2.9. Directory Sync from WorkOS: creates, reactivates and deactivates users
    // from a customer's directory. Single sign-on itself stays on. While this is
    // parked, an administrator deactivates leavers by hand.
    name: 'scim',
    what: 'User provisioning from a customer directory (WorkOS Directory Sync)',
    paths: ['/api/workos/scim'],
    jobs: [],
  },
  {
    // 2.7. The separate portals for auditors and verifiers, and the operator
    // routes that grant them access. The audit package, each organisation's
    // own audit chain and public verification stay on.
    name: 'assurance-portals',
    what: 'The auditor and verifier portals, and granting access to them',
    paths: [
      '/auditor',
      '/verifier',
      '/api/verifier',
      '/api/admin/auditor-access',
      '/api/admin/verification-assignments',
    ],
    jobs: [],
  },
  {
    // 2.8. Agreeing the wording of a figure with another company, and naming a
    // steward per kind of data. The definitions themselves stay (labels, exports
    // and units use them), as do flag routing, due dates and the escalation job.
    // With no steward named, a flag goes to the longest-standing admin.
    name: 'definition-agreements',
    what: 'Agreeing what a figure means with another company, and naming data stewards',
    paths: ['/api/definitions/agreements', '/settings/stewards', '/api/stewards'],
    jobs: [],
  },
  {
    // 2.6. Sector benchmarks, the privacy maths behind them, the consent that
    // feeds them, and the institutional enquiry page that sells them. Selling
    // insights is a different business from converting data. Stored consents
    // stay as given.
    name: 'benchmarks',
    what: 'Sector benchmarks, their privacy maths and consent, and the institutional enquiry page',
    paths: [
      '/benchmarks',
      '/api/benchmarks',
      '/api/admin/benchmarks',
      '/api/settings/benchmark-consent',
      '/api/entities/*/benchmark-consent',
      '/institutional',
      '/api/institutional',
    ],
    jobs: [],
  },
  {
    // 2.6. An admin experiment that only groups field names. Discovering the
    // shape of unfamiliar data is rebuilt properly as 4B.5.
    name: 'schema-inference',
    what: 'The admin experiment that groups field names across documents',
    paths: ['/api/admin/schema-inference'],
    jobs: [],
  },
  {
    // 2.5. Collecting data from a supplier network: data requests, request
    // emails, questionnaires, the supply-chain page and its readiness score,
    // and the form a supplier fills in for a request. A different workflow from
    // converting data. Share links, access grants and revoke stay on, and so
    // does the API (/api/v1). The menu shows Sharing in place of Requests.
    name: 'buyer-network',
    what: 'Data requests, request emails, questionnaires and the supply-chain page',
    paths: [
      '/requests',
      '/inbound-requests',
      '/questionnaires',
      '/supply-chain',
      '/submit',
      '/api/requests',
      '/api/inbound-requests',
      '/api/questionnaires',
      '/api/submit',
    ],
    jobs: ['parse-inbound-request'],
  },
]

type Env = Record<string, string | undefined>

/** The features switched back on for this deployment. */
export function featuresOn(env: Env = process.env): Set<string> {
  return new Set(
    (env.ARBOR_FEATURES_ON ?? '')
      .split(',')
      .map(name => name.trim().toLowerCase())
      .filter(Boolean),
  )
}

/** Whether a prefix covers a path, on whole segments; `*` stands for one segment, such as an id. */
function covers(prefix: string, pathname: string): boolean {
  const want = prefix.split('/')
  const have = pathname.split('/')
  return have.length >= want.length && want.every((segment, i) => segment === '*' || segment === have[i])
}

/** The parked, switched-off feature a path belongs to, or null. */
export function parkedFor(
  pathname: string,
  env: Env = process.env,
  registry: readonly ParkedFeature[] = PARKED,
): ParkedFeature | null {
  const on = featuresOn(env)
  return registry.find(f => !on.has(f.name) && f.paths.some(p => covers(p, pathname))) ?? null
}

/** The Inngest functions to serve: every one whose feature is not parked. */
export function servedFunctions<T extends { id(): string }>(
  functions: T[],
  env: Env = process.env,
  registry: readonly ParkedFeature[] = PARKED,
): T[] {
  const on = featuresOn(env)
  const parkedJobs = new Set(registry.filter(f => !on.has(f.name)).flatMap(f => f.jobs))
  return functions.filter(fn => !parkedJobs.has(fn.id()))
}

/** Menu links, without those that lead into a parked feature. */
export function visibleLinks<T extends { href: string }>(
  links: T[],
  env: Env = process.env,
  registry: readonly ParkedFeature[] = PARKED,
): T[] {
  return links.filter(link => !parkedFor(link.href, env, registry))
}
