// The proxy's answer for a parked path (refocus to-do 2.1). Kept apart from
// switches.ts because it needs Next's server module, which browser code that
// reads the switch list cannot load.

import { NextResponse, type NextRequest } from 'next/server'
import { PARKED, parkedFor, type ParkedFeature } from '@/lib/switches'

type Env = Record<string, string | undefined>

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
