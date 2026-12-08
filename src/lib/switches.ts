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
// Pure and dependency-free apart from NextResponse, so the proxy can use it.

import { NextResponse, type NextRequest } from 'next/server'

export type ParkedFeature = {
  /** The name to put in ARBOR_FEATURES_ON. Lower case, hyphens. */
  name: string
  /** What it is, in a sentence. */
  what: string
  /** Path prefixes, matched on whole segments: pages, API routes and crons. */
  paths: string[]
  /** Inngest function ids. */
  jobs: string[]
}

/** Every parked feature. Refocus to-do items 2.3 and 2.5–2.12 add entries. */
export const PARKED: readonly ParkedFeature[] = []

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

const covers = (prefix: string, pathname: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

/** The parked, switched-off feature a path belongs to, or null. */
export function parkedFor(
  pathname: string,
  env: Env = process.env,
  registry: readonly ParkedFeature[] = PARKED,
): ParkedFeature | null {
  const on = featuresOn(env)
  return registry.find(f => !on.has(f.name) && f.paths.some(p => covers(p, pathname))) ?? null
}

export const SWITCHED_OFF_PAGE = '/switched-off'

/**
 * The proxy's answer for a parked path: a plain JSON refusal for an API route,
 * the switched-off page (at the same address) for anything else. Null when the
 * path is not parked.
 */
export function parkedResponse(
  req: NextRequest,
  env: Env = process.env,
  registry: readonly ParkedFeature[] = PARKED,
): NextResponse | null {
  const path = req.nextUrl.pathname
  if (!parkedFor(path, env, registry)) return null
  if (path.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'This part of Arbor is switched off.', code: 'FEATURE_OFF' },
      { status: 404 },
    )
  }
  return NextResponse.rewrite(new URL(SWITCHED_OFF_PAGE, req.nextUrl.origin))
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
