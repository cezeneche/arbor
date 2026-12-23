import { evaluateReadiness, TOKEN_WARNING_DAYS } from '../readiness'

// Readiness answers "can this deployment serve the product", not "is the
// process up". A reachable app with no database, a Nucleos that cannot reach
// its own, or a service token that expired yesterday is not ready.
const good = {
  missingEnv: [],
  database: { ok: true },
  nucleos: { ok: true },
  rateLimiter: { ok: true },
  migrations: { ok: true as const },
  serviceToken: { expiresAt: null, daysLeft: null, expired: false },
}

describe('evaluateReadiness', () => {
  it('is ready when everything checks out', () => {
    const r = evaluateReadiness(good)
    expect(r.ready).toBe(true)
    expect(r.warnings).toEqual([])
  })

  it('is not ready without a required setting, the database, or Nucleos', () => {
    expect(evaluateReadiness({ ...good, missingEnv: ['NUCLEOS_URL'] }).ready).toBe(false)
    expect(evaluateReadiness({ ...good, database: { ok: false, detail: 'timeout' } }).ready).toBe(false)
    expect(evaluateReadiness({ ...good, nucleos: { ok: false, detail: '503' } }).ready).toBe(false)
  })

  it('is not ready when the rate limiter is unreachable, because sign-in fails closed', () => {
    const r = evaluateReadiness({ ...good, rateLimiter: { ok: false, detail: 'Upstash did not answer.' } })
    expect(r.ready).toBe(false)
    expect(r.checks.rateLimiter.detail).toBe('Upstash did not answer.')
  })

  it('is not ready once the Nucleos service token has expired', () => {
    const r = evaluateReadiness({
      ...good,
      serviceToken: { expiresAt: '2026-01-01T00:00:00.000Z', daysLeft: -3, expired: true },
    })
    expect(r.ready).toBe(false)
  })

  it('stays ready but warns when the token expires soon', () => {
    const r = evaluateReadiness({
      ...good,
      serviceToken: {
        expiresAt: '2026-10-01T00:00:00.000Z',
        daysLeft: TOKEN_WARNING_DAYS - 1,
        expired: false,
      },
    })
    expect(r.ready).toBe(true)
    expect(r.warnings.join(' ')).toMatch(/expires in/)
  })

  it('names missing settings but never their values', () => {
    const r = evaluateReadiness({ ...good, missingEnv: ['RESEND_API_KEY'] })
    expect(r.checks.environment).toEqual({ ok: false, missing: ['RESEND_API_KEY'] })
  })
})

// A cold Nucleos takes 20–45 s to answer, longer than the probe waits. Slow is
// not down: readiness stays green and says so, so a deploy is not an outage.
describe('a slow Nucleos', () => {
  it('stays ready, with a warning', () => {
    const r = evaluateReadiness({
      ...good,
      nucleos: { ok: true, slow: true, detail: 'Nucleos did not answer within 3 s.' },
    })
    expect(r.ready).toBe(true)
    expect(r.warnings).toEqual(['Nucleos did not answer within 3 s. It is probably starting up.'])
  })
})

describe('migrations', () => {
  it('is not ready when the database lacks a migration this build needs, and says which', () => {
    const r = evaluateReadiness({
      ...good,
      migrations: {
        ok: false,
        missing: ['20261217000000_email_not_accepted_notification'],
        detail: 'missing 1',
      },
    })
    expect(r.ready).toBe(false)
    expect(r.checks.migrations).toEqual({
      ok: false,
      missing: ['20261217000000_email_not_accepted_notification'],
      detail: 'missing 1',
    })
  })

  it('stays ready, with a warning, when the migrations table cannot be read', () => {
    const r = evaluateReadiness({ ...good, migrations: { ok: true as const, warning: 'could not read' } })
    expect(r.ready).toBe(true)
    expect(r.warnings).toContain('could not read')
  })
})
