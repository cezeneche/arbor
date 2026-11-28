/**
 * Signup refuses an account whose terms were not agreed to. The checkbox used to
 * be checked in the browser only: its value never reached the server, so any
 * direct request could create an account without it.
 */
jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true })),
  RATE_LIMITS: { signup: {} },
}))
jest.mock('@/lib/signup-access', () => ({ checkSignupAccess: () => ({ allowed: true }) }))
jest.mock('@/lib/auth/verify-email-send', () => ({ sendEmailVerification: jest.fn(async () => undefined) }))
jest.mock('bcryptjs', () => ({ hash: jest.fn(async () => 'hashed') }))
jest.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: jest.fn(async () => null) } } }))

const createAccount = jest.fn<
  Promise<{ entityId: string; userId: string }>,
  [unknown, Record<string, unknown>]
>(async () => ({ entityId: 'ent-1', userId: 'user-1' }))
jest.mock('@/lib/auth/create-account', () => ({
  createAccount: (db: unknown, input: Record<string, unknown>) => createAccount(db, input),
  EmailTakenError: class extends Error {},
}))

import { NextRequest } from 'next/server'
import { POST } from '../route'
import { TERMS_VERSION } from '@/lib/legal/terms-version'

const body = {
  companyName: 'Acme Steel',
  sector: 'steel',
  country: 'GB',
  name: 'Ada',
  email: 'Ada@Acme.test',
  password: 'correct horse battery',
}
const post = (b: unknown) =>
  POST(new NextRequest('http://arbor.test/api/signup', { method: 'POST', body: JSON.stringify(b) }))

beforeEach(() => jest.clearAllMocks())

it('refuses an account whose terms were not agreed to', async () => {
  const res = await post(body)
  expect(res.status).toBe(400)
  expect((await res.json()).error).toMatch(/agree to the terms/i)
  expect(createAccount).not.toHaveBeenCalled()
})

it('refuses acceptTerms that is anything but true', async () => {
  const res = await post({ ...body, acceptTerms: 'yes' })
  expect(res.status).toBe(400)
  expect(createAccount).not.toHaveBeenCalled()
})

it('creates the account, with the terms version, once they are agreed to', async () => {
  const res = await post({ ...body, acceptTerms: true })
  expect(res.status).toBe(200)
  expect(createAccount).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ email: 'ada@acme.test', termsVersion: TERMS_VERSION }),
  )
})
