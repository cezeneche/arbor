// Readiness: can this deployment serve the product right now.
//
// Public for uptime monitors, which get only ready / not ready (200 / 503).
// The per-check breakdown — which settings are missing, when the Nucleos token
// expires — is for operators, behind the CRON_SECRET bearer the scheduled jobs
// already use.
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { missingProductionEnv } from '@/lib/production-env'
import { evaluateReadiness } from '@/lib/readiness'
import { migrationsCheck, type AppliedMigration, type MigrationsCheck } from '@/lib/migrations'
import { rateLimiterHealth } from '@/lib/rate-limit'
import { monitoredServiceToken, serviceTokenExpiry } from '@/lib/nucleos/service-auth'
import { probeNucleos } from '@/lib/nucleos/readiness-probe'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'
import { isCronRequest } from '@/lib/cron'

export const dynamic = 'force-dynamic'

const TIMEOUT_MS = 3000

// Bounded like the Nucleos probe: a hung connection must read as not ready,
// not hang the check an uptime monitor is waiting on.
async function checkDatabase(): Promise<{ ok: boolean; detail?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, timedOut])
    return { ok: true }
  } catch {
    return { ok: false, detail: 'The database did not answer.' }
  } finally {
    clearTimeout(timer)
  }
}

// The migrations the database has, against those this build was made with: a
// deployment ahead of its database fails on the screens that need the missing
// change (23 December 2026). Unreadable reads as a warning, not a failure.
async function checkMigrations(): Promise<MigrationsCheck> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)
  })
  try {
    const rows = await Promise.race([
      prisma.$queryRaw<
        AppliedMigration[]
      >`SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations`,
      timedOut,
    ])
    return migrationsCheck(rows)
  } catch {
    return migrationsCheck(null)
  } finally {
    clearTimeout(timer)
  }
}

export async function GET(req: NextRequest) {
  // With CBAM switched off (refocus 2.3) nothing depends on Nucleos.
  const cbamOn = cbamSwitchedOn()
  const [database, migrations, nucleos, rateLimiter] = await Promise.all([
    checkDatabase(),
    checkMigrations(),
    cbamOn
      ? probeNucleos(process.env.NUCLEOS_URL, { timeoutMs: TIMEOUT_MS })
      : { ok: true, detail: 'CBAM is switched off; Nucleos is not needed.' },
    rateLimiterHealth(),
  ])
  const readiness = evaluateReadiness({
    missingEnv: missingProductionEnv(process.env),
    database,
    nucleos,
    rateLimiter,
    migrations,
    serviceToken: cbamOn
      ? serviceTokenExpiry(monitoredServiceToken())
      : { expiresAt: null, daysLeft: null, expired: false },
  })

  const operator = isCronRequest(req.headers.get('authorization'))
  return NextResponse.json(operator ? readiness : { ready: readiness.ready }, {
    status: readiness.ready ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  })
}
