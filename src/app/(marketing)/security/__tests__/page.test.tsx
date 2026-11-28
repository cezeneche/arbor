/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import SecurityPage from '../page'

// The security page is read by procurement and security reviewers. It used to
// name none of the controls in place and asked readers not to rely on "any
// particular deployment posture". Each claim pinned here is checked against the
// code: auth-helpers-pure.ts (admin 2FA), rate-limit.ts, db-tls.ts,
// .github/workflows/backup.yml, sentry-options.ts, the API key store.

describe('Security page', () => {
  beforeEach(() => render(<SecurityPage />))

  it('states the controls that are in place', () => {
    expect(screen.getByText(/two-factor sign-in is required for every administrator/i)).toBeInTheDocument()
    expect(screen.getByText(/failed sign-in attempts are limited/i)).toBeInTheDocument()
    expect(screen.getByText(/connections to the database are encrypted/i)).toBeInTheDocument()
    expect(screen.getByText(/every night/i)).toHaveTextContent(/encrypted/i)
    expect(screen.getByText(/restored into a separate database and checked/i)).toBeInTheDocument()
    expect(screen.getByText(/request bodies, cookies/i)).toBeInTheDocument()
    expect(screen.getByText(/stored only as a hash/i)).toBeInTheDocument()
  })

  it('keeps the limits it must state', () => {
    expect(screen.getByText(/does not check that a document is accurate/i)).toBeInTheDocument()
    expect(screen.getByText(/copies downloaded from Arbor are outside its control/i)).toBeInTheDocument()
  })

  it('no longer hedges about its own deployment', () => {
    expect(screen.queryByText(/deployment posture/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/two-factor setup flow/i)).not.toBeInTheDocument()
  })
})
