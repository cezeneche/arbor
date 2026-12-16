import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { rateLimitKey } from '@/lib/rate-limit-pure'
import { redisCredentials } from '@/lib/redis-credentials'
import { logError, logWarn } from '@/lib/log'

// Sliding-window rate limiting backed by Upstash Redis.
// The client is instantiated lazily so `next build` never needs the secrets,
// and the limiter fails OPEN when Upstash is unconfigured (availability over
// strictness) — a warning is logged in production so misconfig is visible.

type Duration = `${number} ${'s' | 'm' | 'h' | 'd'}`

export interface RateLimitConfig {
  prefix: string
  limit: number
  window: Duration
}

export const RATE_LIMITS = {
  // Keyed by IP: blocks password spray without letting anyone lock out a victim by email.
  login: { prefix: 'login', limit: 8, window: '10 m' },
  // Keyed by IP: caps reset-email spam.
  forgotPassword: { prefix: 'forgot-pw', limit: 5, window: '60 m' },
  // Keyed by IP: tokens are 256-bit so this is abuse protection, not anti-brute-force.
  resetPassword: { prefix: 'reset-pw', limit: 10, window: '60 m' },
  // Keyed by user id: the real anti-brute-force gate for the 6-digit TOTP / recovery codes.
  twoFactor: { prefix: '2fa', limit: 6, window: '10 m' },
  // keyed by IP: caps automated account creation.
  signup: { prefix: 'signup', limit: 5, window: '60 m' },
  // keyed by IP: caps probing of public supplier submission links.
  submitToken: { prefix: 'submit-token', limit: 30, window: '10 m' },
  // keyed by IP: caps probing of public CBAM supplier form links.
  supplierForm: { prefix: 'supplier-form', limit: 20, window: '10 m' },
  // keyed by IP: caps probing of the public audit-package verify endpoint.
  verifyPublic: { prefix: 'verify-public', limit: 10, window: '1 m' },
  // keyed by entity (API key): buyer query API budget.
  buyerApi: { prefix: 'buyer-api', limit: 100, window: '1 m' },
  // Keyed by IP: caps spam to the public institutional enquiry form.
  institutionalEnquiry: { prefix: 'inst-enquiry', limit: 5, window: '60 m' },
  pilotEnquiry: { prefix: 'pilot-enquiry', limit: 5, window: '60 m' },
  // Keyed by share token: collapses repeated views into one access-log write per window.
  shareView: { prefix: 'share-view', limit: 1, window: '5 m' },
} as const satisfies Record<string, RateLimitConfig>

let _redis: Redis | null = null
function getRedis(): Redis | null {
  const credentials = redisCredentials(process.env)
  if (!credentials) return null
  if (!_redis) _redis = new Redis(credentials)
  return _redis
}

const limiterCache = new Map<string, Ratelimit>()
function getLimiter(config: RateLimitConfig): Ratelimit | null {
  const redis = getRedis()
  if (!redis) return null
  const cacheKey = `${config.prefix}:${config.limit}:${config.window}`
  let limiter = limiterCache.get(cacheKey)
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(config.limit, config.window),
      prefix: `ratelimit:${config.prefix}`,
      analytics: false,
    })
    limiterCache.set(cacheKey, limiter)
  }
  return limiter
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
}

/**
 * How to behave when the limiter cannot run (Upstash unconfigured or Redis error).
 *   'open'   — allow the request (availability over strictness). Default.
 *   'closed' — deny the request. Use where the limiter is the only brute-force
 *              gate and a silent bypass is unacceptable (TOTP verify, login).
 */
export type RateLimitFailMode = 'open' | 'closed'

export interface CheckRateLimitOptions {
  failMode?: RateLimitFailMode
}

/**
 * Check (and consume) one unit of the given limit for `identifier`.
 * Returns { allowed: false } when the caller has exceeded the window, or when the
 * limiter is unavailable and `failMode` is 'closed'.
 */
export async function checkRateLimit(
  config: RateLimitConfig,
  identifier: string,
  opts: CheckRateLimitOptions = {},
): Promise<RateLimitResult> {
  const failMode = opts.failMode ?? 'open'
  const limiter = getLimiter(config)
  if (!limiter) {
    // Missing config is a deploy error on a fail-closed path — surface it loudly.
    const log = failMode === 'closed' ? console.error : console.warn
    if (failMode === 'closed' || process.env.NODE_ENV === 'production') {
      log(`[rate-limit] Upstash not configured — '${config.prefix}' failing ${failMode}`)
    }
    return { allowed: failMode === 'open', remaining: failMode === 'open' ? config.limit : 0 }
  }
  try {
    const { success, remaining } = await limiter.limit(rateLimitKey(config.prefix, identifier))
    return { allowed: success, remaining }
  } catch (e) {
    // A Redis hiccup must not silently drop a fail-closed brute-force gate.
    logError('rate-limit: check failed', e, { prefix: config.prefix, failMode })
    return { allowed: failMode === 'open', remaining: failMode === 'open' ? config.limit : 0 }
  }
}

/**
 * Whether the limiter can reach Upstash. Sign-in fails closed, so an unreachable
 * limiter rejects every password as if it were wrong — readiness reports this
 * rather than leaving the deployment looking healthy while nobody can log in.
 */
export async function rateLimiterHealth(): Promise<{ ok: boolean; detail?: string }> {
  const redis = getRedis()
  if (!redis) {
    return { ok: false, detail: 'UPSTASH_REDIS_REST_URL / _TOKEN are not set, so nobody can sign in.' }
  }
  try {
    await redis.ping()
    return { ok: true }
  } catch {
    return { ok: false, detail: 'Upstash did not answer, so nobody can sign in.' }
  }
}

/**
 * Single-use claim on `key`, expiring after `ttlSeconds`. Returns true the first
 * time a key is seen and false for every repeat inside the window.
 *
 * Used as the replay guard on signed inbound webhooks, alongside the timestamp
 * tolerance in the signature itself: the timestamp bounds how long a captured
 * delivery stays valid, and this stops it being delivered twice inside that
 * window. Honest limit — with Upstash unconfigured there is nowhere to record the
 * claim, so it returns true and the timestamp window is the only guard left.
 */
export async function claimOnce(key: string, ttlSeconds: number): Promise<boolean> {
  const redis = getRedis()
  if (!redis) {
    if (process.env.NODE_ENV === 'production') {
      logWarn('replay-guard: Upstash not configured, deliveries are not de-duplicated')
    }
    return true
  }
  try {
    const stored = await redis.set(`once:${key}`, '1', { nx: true, ex: ttlSeconds })
    return stored === 'OK'
  } catch (e) {
    logError('replay-guard: claim failed, allowing delivery', e)
    return true
  }
}

/**
 * Give a claim back, so the same delivery is processed when it is sent again.
 * For a webhook that claimed a delivery and then could not finish it: without
 * this, the provider's retry is taken for a replay and the delivery is lost.
 */
export async function releaseOnce(key: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.del(`once:${key}`)
  } catch (e) {
    logError('replay-guard: could not release a claim', e)
  }
}
