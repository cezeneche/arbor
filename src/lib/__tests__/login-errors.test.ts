/**
 * Why the login page was reached. Company sign-in (SSO) and session checks send
 * people back to /login?error=<code>; the page used to read none of them, so a
 * failed company sign-in landed on a plain login form with no explanation.
 */
import { loginErrorMessage } from '../login-errors'

const CODES = [
  'sso_email_required',
  'sso_unavailable',
  'sso_not_configured',
  'sso_no_code',
  'sso_state',
  'sso_exchange_failed',
  'sso_incomplete_profile',
  'sso_unknown_org',
  'sso_email_other_org',
  'sso_account_disabled',
  'account_disabled',
  'session_revoked',
]

describe('loginErrorMessage', () => {
  it.each(CODES)('explains %s in a sentence', code => {
    const message = loginErrorMessage(code)
    expect(message).toMatch(/^[A-Z].*\.$/)
    expect(message).not.toContain('sso_')
  })

  it('tells someone whose company has no SSO set up to use their password', () => {
    expect(loginErrorMessage('sso_not_configured')).toMatch(/email and password/i)
  })

  it('has a fallback for a code it does not know', () => {
    expect(loginErrorMessage('sso_something_new')).toMatch(/did not finish/i)
  })

  it('says nothing when there is no code', () => {
    expect(loginErrorMessage(null)).toBeNull()
    expect(loginErrorMessage('')).toBeNull()
  })
})
