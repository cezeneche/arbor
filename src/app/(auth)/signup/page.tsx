'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { ONBOARDING_ACKNOWLEDGEMENT } from '@/lib/legal/terms-version'
import { pilotRequestHref } from '@/lib/marketing/pilot'

const SECTORS = [
  { value: 'steel', label: 'Steel' },
  { value: 'aluminium', label: 'Aluminium' },
  { value: 'cement', label: 'Cement' },
  { value: 'fertilisers', label: 'Fertilisers' },
  { value: 'hydrogen', label: 'Hydrogen' },
  { value: 'manufacturing', label: 'Manufacturing (other)' },
  { value: 'logistics', label: 'Logistics' },
  { value: 'agriculture', label: 'Agriculture' },
  { value: 'other', label: 'Other' },
]

const COUNTRIES = [
  { value: 'GB', label: 'United Kingdom' },
  { value: 'DE', label: 'Germany' },
  { value: 'FR', label: 'France' },
  { value: 'NL', label: 'Netherlands' },
  { value: 'BE', label: 'Belgium' },
  { value: 'PL', label: 'Poland' },
  { value: 'IT', label: 'Italy' },
  { value: 'ES', label: 'Spain' },
  { value: 'IE', label: 'Ireland' },
  { value: 'US', label: 'United States' },
  { value: 'CN', label: 'China' },
  { value: 'IN', label: 'India' },
  { value: 'ZZ', label: 'Other' },
]

export default function SignupPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [entityType, setEntityType] = useState<'SUPPLIER' | 'BUYER'>(() =>
    searchParams.get('audience') === 'buyer' ? 'BUYER' : 'SUPPLIER',
  )
  const [companyName, setCompanyName] = useState('')
  const [sector, setSector] = useState('')
  const [country, setCountry] = useState('GB')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [agreedToTerms, setAgreedToTerms] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!agreedToTerms) {
      setError('You must agree to the Terms of Service and Privacy Policy to create an account.')
      return
    }
    setError(null)
    setLoading(true)

    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          sector,
          country,
          name,
          email,
          password,
          entityType,
          inviteCode,
          acceptTerms: agreedToTerms,
        }),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.error ?? 'Something went wrong. Your entries are still here; please try again.')
        return
      }

      const result = await signIn('credentials', { email, password, redirect: false })
      if (result?.error) {
        setError('Account created but sign-in failed. Try signing in manually.')
        return
      }
      router.push('/onboarding')
    } catch {
      setError(
        'We could not complete signup. Your entries are still here; check your connection and try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  const labelStyle = {
    display: 'block',
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.medium,
    color: colours.textSecondary,
    letterSpacing: typography.tracking.wider,
    textTransform: 'uppercase' as const,
    marginBottom: '6px',
  }

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.light,
    color: colours.textPrimary,
    backgroundColor: colours.surface,
    border: `1px solid ${colours.border}`,
    borderRadius: '4px',
    boxSizing: 'border-box' as const,
  }

  return (
    <div
      style={{
        backgroundColor: colours.surface,
        border: `1px solid ${colours.border}`,
        borderRadius: '8px',
        padding: spacing[6],
        width: '100%',
        maxWidth: '480px',
      }}
    >
      <div style={{ marginBottom: spacing[5] }}>
        <h1 style={textStyles.pageTitle}>arbor</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Create your pilot account
        </p>
        <p style={{ ...textStyles.caption, color: colours.textSecondary, margin: `${spacing[2]} 0 0` }}>
          arbor is in a private pilot. You need an invite code to sign up.{' '}
          <a href={pilotRequestHref()} style={{ color: colours.textPrimary }}>
            Request pilot access
          </a>
          .
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: spacing[2] }}>
        {/* Entity type */}
        <div>
          <p style={{ ...labelStyle, marginBottom: '8px' }}>I am signing up as a</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {(
              [
                {
                  value: 'SUPPLIER',
                  heading: 'Supplier / manufacturer',
                  sub: 'Manage and share our operational data',
                },
                { value: 'BUYER', heading: 'Buyer / large company', sub: 'Request and review supplier data' },
              ] as const
            ).map(opt => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setEntityType(opt.value)}
                style={{
                  padding: '12px',
                  border: `1.5px solid ${entityType === opt.value ? colours.navy : colours.border}`,
                  borderRadius: '4px',
                  backgroundColor: entityType === opt.value ? colours.background : colours.surface,
                  cursor: 'pointer',
                  textAlign: 'left' as const,
                }}
              >
                <div
                  style={{
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.medium,
                    color: colours.textPrimary,
                    marginBottom: '4px',
                  }}
                >
                  {opt.heading}
                </div>
                <div
                  style={{
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.light,
                    color: colours.textSecondary,
                    lineHeight: '1.4',
                  }}
                >
                  {opt.sub}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div style={{ borderTop: `1px solid ${colours.border}`, marginTop: '4px' }} />

        <div>
          <label htmlFor="inviteCode" style={labelStyle}>
            Invite code
          </label>
          <input
            id="inviteCode"
            type="text"
            value={inviteCode}
            onChange={e => setInviteCode(e.target.value)}
            autoComplete="off"
            style={inputStyle}
          />
        </div>

        <div>
          <label htmlFor="companyName" style={labelStyle}>
            Company name
          </label>
          <input
            id="companyName"
            type="text"
            value={companyName}
            onChange={e => setCompanyName(e.target.value)}
            required
            placeholder="e.g. Midlands Steel Ltd"
            style={inputStyle}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: spacing[2] }}>
          <div>
            <label htmlFor="sector" style={labelStyle}>
              Sector
            </label>
            <select
              id="sector"
              value={sector}
              onChange={e => setSector(e.target.value)}
              required
              style={inputStyle}
            >
              <option value="">Select…</option>
              {SECTORS.map(s => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="country" style={labelStyle}>
              Country
            </label>
            <select
              id="country"
              value={country}
              onChange={e => setCountry(e.target.value)}
              required
              style={inputStyle}
            >
              {COUNTRIES.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ borderTop: `1px solid ${colours.border}`, marginTop: '4px' }} />

        <div>
          <label htmlFor="name" style={labelStyle}>
            Your name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            placeholder="e.g. Sarah Jones"
            style={inputStyle}
          />
        </div>

        <div>
          <label htmlFor="email" style={labelStyle}>
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            style={inputStyle}
          />
        </div>

        <div>
          <label htmlFor="password" style={labelStyle}>
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={8}
            style={inputStyle}
          />
          <p
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.light,
              color: colours.textTertiary,
              margin: '6px 0 0',
            }}
          >
            At least 8 characters
          </p>
        </div>

        {/* Terms acceptance, with the onboarding acknowledgement it records (PRD §23.3) */}
        <p
          style={{
            fontSize: typography.sizes.xs,
            fontWeight: typography.weights.light,
            color: colours.textSecondary,
            lineHeight: '1.5',
            margin: `${spacing[1]} 0 0`,
          }}
        >
          {ONBOARDING_ACKNOWLEDGEMENT}
        </p>
        <label
          style={{
            display: 'flex',
            gap: '10px',
            alignItems: 'flex-start',
            cursor: 'pointer',
            marginTop: spacing[1],
          }}
        >
          <input
            type="checkbox"
            checked={agreedToTerms}
            onChange={e => setAgreedToTerms(e.target.checked)}
            style={{ marginTop: '2px', flexShrink: 0, accentColor: colours.navy }}
          />
          <span
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.light,
              color: colours.textSecondary,
              lineHeight: '1.5',
            }}
          >
            I agree to the{' '}
            <a
              href="/legal/terms"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: colours.navy, textDecoration: 'none' }}
            >
              Terms of Service
            </a>{' '}
            and{' '}
            <a
              href="/legal/privacy"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: colours.navy, textDecoration: 'none' }}
            >
              Privacy Policy
            </a>
          </span>
        </label>

        {error && (
          <p
            style={{
              fontSize: typography.sizes.sm,
              fontWeight: typography.weights.light,
              color: colours.red,
              backgroundColor: colours.redBg,
              padding: '10px 12px',
              borderRadius: '4px',
              margin: 0,
            }}
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            marginTop: spacing[1],
            padding: '12px',
            backgroundColor: loading ? colours.navyHover : colours.navy,
            color: colours.surface,
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.medium,
            border: 'none',
            borderRadius: '4px',
            cursor: loading ? 'not-allowed' : 'pointer',
            letterSpacing: typography.tracking.wide,
          }}
        >
          {loading ? 'Creating account…' : 'Create account'}
        </button>

        <p
          style={{
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.light,
            color: colours.textSecondary,
            textAlign: 'center',
            margin: `${spacing[1]} 0 0`,
          }}
        >
          Already have an account?{' '}
          <Link
            href="/login"
            style={{ color: colours.navy, textDecoration: 'none', fontWeight: typography.weights.medium }}
          >
            Sign in
          </Link>
        </p>
      </form>
    </div>
  )
}
