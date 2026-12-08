import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REQUIRED_PRODUCTION_ENV, missingProductionEnv } from '../production-env'

// A production build without these deploys an app that fails on first use —
// login fails closed without Redis, every CBAM document errors without Nucleos,
// nothing extracts without Inngest. Refusing the build is loud; failing at
// request time is invisible until a customer finds it.
describe('missingProductionEnv', () => {
  // Redis is not in the list: either pair of names satisfies it, so it is
  // checked separately.
  const complete: Record<string, string> = {
    ...Object.fromEntries(REQUIRED_PRODUCTION_ENV.map(k => [k, 'set'])),
    NUCLEOS_INTERNAL_TOKEN: 'set',
    // Nucleos is needed only while CBAM is switched on (refocus 2.3).
    ARBOR_FEATURES_ON: 'cbam',
    UPSTASH_REDIS_REST_URL: 'https://u.example',
    UPSTASH_REDIS_REST_TOKEN: 'u-token',
  }

  it('passes when everything is set', () => {
    expect(missingProductionEnv(complete)).toEqual([])
  })

  it('names what is missing, including an empty value', () => {
    expect(missingProductionEnv({ ...complete, NUCLEOS_URL: undefined })).toEqual(['NUCLEOS_URL'])
  })

  it('accepts either name for the Redis credentials, and reports one entry when neither is set', () => {
    const noRedis = { ...complete, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' }
    expect(missingProductionEnv(noRedis)).toEqual(['UPSTASH_REDIS_REST_URL / KV_REST_API_URL (+ token)'])
    expect(
      missingProductionEnv({
        ...noRedis,
        KV_REST_API_URL: 'https://kv.example',
        KV_REST_API_TOKEN: 'kv-token',
      }),
    ).toEqual([])
  })

  it('accepts either Nucleos credential, and names both when neither is set', () => {
    const neither = { ...complete, NUCLEOS_INTERNAL_TOKEN: undefined, NUCLEOS_OIDC_AUDIENCE: undefined }
    expect(missingProductionEnv(neither)).toEqual(['NUCLEOS_OIDC_AUDIENCE or NUCLEOS_INTERNAL_TOKEN'])
    expect(missingProductionEnv({ ...neither, NUCLEOS_OIDC_AUDIENCE: 'https://n' })).toEqual([])
    expect(missingProductionEnv({ ...neither, NUCLEOS_INTERNAL_TOKEN: 't' })).toEqual([])
  })

  it('covers every service a request depends on', () => {
    for (const name of [
      'DATABASE_URL',
      'AUTH_SECRET',
      'AUDIT_CHAIN_SECRET',
      'NUCLEOS_URL',
      'INNGEST_EVENT_KEY',
      'INNGEST_SIGNING_KEY',
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
      'RESEND_API_KEY',
      'CRON_SECRET',
    ]) {
      expect(REQUIRED_PRODUCTION_ENV).toContain(name)
    }
  })

  // Refocus 2.3: CBAM is switched off, so Nucleos is not needed to run.
  it('needs no Nucleos settings while CBAM is switched off', () => {
    const off = {
      ...complete,
      ARBOR_FEATURES_ON: undefined,
      NUCLEOS_URL: undefined,
      NUCLEOS_INTERNAL_TOKEN: undefined,
    }
    expect(missingProductionEnv(off)).toEqual([])
  })
})

// next.config.ts loads this file to refuse a build with missing settings, and
// Next's config loader cannot resolve the "@/" alias: one such import broke
// every production build (refocus 2.3).
it('imports only by relative path, so next.config.ts can load it', () => {
  const source = readFileSync(join(__dirname, '..', 'production-env.ts'), 'utf8')
  expect(source).not.toMatch(/from '@\//)
})
