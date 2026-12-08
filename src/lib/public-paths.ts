// Paths reachable without an authenticated session. Everything here either
// renders a public/marketing page, is an auth entry point, or handles its own
// authentication (API key, Bearer token, or webhook signature). The routing
// middleware (proxy.ts) redirects all other unauthenticated requests to /login.
//
// Kept pure and dependency-free so the Edge-runtime middleware can import it
// without pulling in Prisma/bcrypt, and so the allowlist is unit-testable.

const PUBLIC_PREFIXES = [
  // Marketing + informational
  '/robots.txt',
  '/sitemap.xml',
  '/pricing',
  '/legal',
  '/security',
  '/docs',
  '/about',
  '/how-it-works',
  '/cbam-compliance',
  '/institutional',
  '/request-access',
  // Auth entry points
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/2fa-verify',
  '/sso',
  // Scoped supplier/buyer entry links. The token is the credential — the whole
  // audience for these has no account, so a session check makes them unreachable
  // by everyone they were built for.
  '/submit',
  '/share',
  '/supplier',
  // offline Merkle inclusion verifier (client-only, no data fetched)
  '/verify-merkle',
  // Shown in place of a parked feature's pages (src/lib/switches.ts); says only
  // that the feature is switched off.
  '/switched-off',
  // Self-authenticating / public API routes
  '/api/legal',
  '/api/auth',
  '/api/submit',
  // The CBAM supplier form's submission. The URL token is the credential and
  // Nucleos validates it; without this the form page loads and its submit
  // is redirected to /login.
  '/api/supplier-form',
  '/api/signup',
  '/api/inngest',
  '/api/inbound-email',
  '/api/workos',
  '/api/v1',
  '/api/query',
  '/api/records/convert',
  '/api/institutional',
  '/api/pilot-enquiry',
  '/api/audit/verify-public',
  // Sentry's alert webhook — verified by its Sentry-Hook-Signature HMAC.
  '/api/alerts/sentry',
  // Sentry's browser tunnel (tunnelRoute in next.config.ts): a rewrite that
  // forwards error envelopes to Sentry and reads nothing of ours.
  '/monitoring',
  // Scheduled jobs — each route enforces its own CRON_SECRET Bearer auth.
  '/api/cron',
  // Readiness for uptime monitors: ready / not ready only without the
  // CRON_SECRET bearer.
  '/api/health',
] as const

/**
 * Whether a path is reachable without a session.
 *
 * Matching is on whole segments, not raw string prefixes. A bare `startsWith`
 * means every entry silently opens its own neighbours — adding `/supplier` for
 * the token form would also expose `/suppliers`, and `/login` already matched
 * anything beginning with those six characters. Nothing had gone wrong yet, but
 * the next entry added is the one that does, and the mistake is invisible until
 * something private is already public.
 */
export function isPublicPath(pathname: string): boolean {
  if (pathname === '/') return true
  return PUBLIC_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
}
