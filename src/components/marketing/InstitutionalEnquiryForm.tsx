'use client'

import { useState } from 'react'

const INTEREST_AREAS = [
  { value: 'BENCHMARKS', label: 'Sector benchmark data' },
  { value: 'DATA_PARTNERSHIP', label: 'Data partnership programme' },
  { value: 'POLICY', label: 'Policy or regulatory use' },
  { value: 'OTHER', label: 'Other' },
]

export function InstitutionalEnquiryForm() {
  const [form, setForm] = useState({
    orgName: '',
    contactName: '',
    email: '',
    role: '',
    interestArea: '',
    message: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function set(field: string, value: string) {
    setForm(prev => ({ ...prev, [field]: value }))
    setError(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)

    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 20_000)
    try {
      const res = await fetch('/api/institutional/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        signal: controller.signal,
      })

      if (res.ok) {
        setSubmitted(true)
      } else {
        const data: unknown = await res.json().catch(() => null)
        const message =
          data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
            ? data.error
            : null
        setError(message ?? 'We could not save your enquiry. Your entries are still here; please try again.')
      }
    } catch {
      setError(
        'We could not confirm receipt of your enquiry. Your entries are still here. Check your connection and try again, or email hello@arbor.io.',
      )
    } finally {
      window.clearTimeout(timeout)
      setSubmitting(false)
    }
  }

  return (
    <div className="mk-request-card">
      <div role="status" aria-live="polite" aria-atomic="true" className="mk-request-success">
        {submitted && (
          <>
            <h2>Enquiry received</h2>
            <p>Your enquiry has been saved. For follow-up, contact hello@arbor.io.</p>
          </>
        )}
      </div>
      {!submitted && (
        <form onSubmit={handleSubmit} aria-busy={submitting}>
          <h2>Express an interest</h2>
          <p>Tell us about your organisation and what you are looking for. Fields marked * are required.</p>
          <div className="mk-form-pair">
            <div>
              <label htmlFor="orgName">Organisation name *</label>
              <input
                id="orgName"
                name="organisation"
                autoComplete="organization"
                maxLength={200}
                required
                value={form.orgName}
                onChange={e => set('orgName', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="contactName">Contact name *</label>
              <input
                id="contactName"
                name="name"
                autoComplete="name"
                maxLength={120}
                required
                value={form.contactName}
                onChange={e => set('contactName', e.target.value)}
              />
            </div>
          </div>
          <div className="mk-form-pair">
            <div>
              <label htmlFor="email">Work email *</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={200}
                required
                value={form.email}
                onChange={e => set('email', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="role">Your role</label>
              <input
                id="role"
                name="role"
                autoComplete="organization-title"
                maxLength={120}
                value={form.role}
                onChange={e => set('role', e.target.value)}
              />
            </div>
          </div>
          <div>
            <label htmlFor="interestArea">Primary area of interest *</label>
            <select
              id="interestArea"
              required
              value={form.interestArea}
              onChange={e => set('interestArea', e.target.value)}
            >
              <option value="">Select an area…</option>
              {INTEREST_AREAS.map(a => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="message">Additional context</label>
            <textarea
              id="message"
              rows={5}
              maxLength={4000}
              value={form.message}
              onChange={e => set('message', e.target.value)}
              placeholder="Describe your use case, data needs, or any questions you have."
            />
          </div>
          {error && (
            <p role="alert" className="mk-form-error">
              {error}
            </p>
          )}
          <p className="mk-form-privacy">
            We use the details you provide to handle your enquiry. See our{' '}
            <a href="/legal/privacy">Privacy Policy</a>.
          </p>
          <button className="mk-button mk-button-navy" type="submit" disabled={submitting}>
            {submitting ? 'Sending…' : 'Send enquiry'}
          </button>
        </form>
      )}
    </div>
  )
}
