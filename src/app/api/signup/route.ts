import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { hash } from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit'
import { getClientIp } from '@/lib/rate-limit-pure'
import { createAccount, EmailTakenError } from '@/lib/auth/create-account'
import { checkSignupAccess } from '@/lib/signup-access'
import { sendEmailVerification } from '@/lib/auth/verify-email-send'
import { TERMS_VERSION } from '@/lib/legal/terms-version'

const signupSchema = z.object({
  companyName: z.string().min(1).max(200),
  sector: z.string().min(1),
  country: z.string().min(2).max(2),
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  entityType: z.enum(['SUPPLIER', 'BUYER']).default('SUPPLIER'),
  inviteCode: z.string().max(100).optional(),
  // Agreement to the Terms and Privacy Policy, checked here and not only in the
  // browser; createAccount records it in the audit chain (PRD §23.3).
  acceptTerms: z.literal(true).optional(),
})

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'))
  const { allowed } = await checkRateLimit(RATE_LIMITS.signup, ip)
  if (!allowed) {
    return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 })
  }

  const body = await req.json().catch(() => null)
  const parsed = signupSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }
  if (parsed.data.acceptTerms !== true) {
    return NextResponse.json(
      {
        error: 'Agree to the Terms of Service and Privacy Policy to create an account.',
        code: 'TERMS_REQUIRED',
      },
      { status: 400 },
    )
  }

  const access = checkSignupAccess(parsed.data.inviteCode, process.env)
  if (!access.allowed) {
    return NextResponse.json(
      {
        error:
          access.reason === 'closed'
            ? 'Arbor is in a private pilot and is not taking new sign-ups. Email hello@arbor.io to ask for access.'
            : 'That invite code is not valid. Email hello@arbor.io if you need one.',
        code: access.reason === 'closed' ? 'SIGNUP_CLOSED' : 'INVITE_REQUIRED',
      },
      { status: 403 },
    )
  }

  const { companyName, sector, country, name, password, entityType } = parsed.data
  // Normalise email casing so it matches login and password-reset lookups.
  const email = parsed.data.email.toLowerCase()

  // A fast answer for the common case. The binding check is the unique
  // constraint inside createAccount, which a concurrent signup cannot slip past.
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 })
  }

  const passwordHash = await hash(password, 12)

  let userId: string
  try {
    ;({ userId } = await createAccount(prisma, {
      companyName,
      sector,
      country,
      entityType,
      name,
      email,
      passwordHash,
      termsVersion: TERMS_VERSION,
    }))
  } catch (e) {
    if (e instanceof EmailTakenError) {
      return NextResponse.json({ error: e.message }, { status: 409 })
    }
    throw e
  }

  // Best-effort: the account works whether or not this arrives.
  await sendEmailVerification({ id: userId, email, name })

  return NextResponse.json({ ok: true })
}
