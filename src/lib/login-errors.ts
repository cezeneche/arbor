// Why someone was sent back to /login. Company sign-in (src/app/api/workos/*)
// and the session checks (src/lib/page-auth.ts) redirect to /login?error=<code>;
// each code gets a sentence that says what happened and what to do.

const MESSAGES: Record<string, string> = {
  sso_email_required: 'Enter your work email, then choose company sign-in.',
  sso_unavailable: 'Company sign-in is not available at the moment. Sign in with your email and password.',
  sso_not_configured:
    'Your organisation has not set up company sign-in. Sign in with your email and password, or ask your administrator to set it up.',
  sso_no_code: 'Company sign-in did not finish. Try again.',
  sso_state:
    'Company sign-in did not finish, because it was started in another tab or took too long. Try again.',
  sso_exchange_failed: 'Your company sign-in service did not confirm who you are. Try again.',
  sso_incomplete_profile:
    'Your company sign-in service did not send your email address. Ask your administrator to check the Arbor connection.',
  sso_unknown_org:
    "Your company's sign-in is not connected to an organisation on Arbor. Ask your administrator to check the Arbor connection.",
  sso_email_other_org:
    'This email address already belongs to another organisation on Arbor, so company sign-in cannot use it. Contact Arbor support to move it.',
  sso_account_disabled:
    'This account has been switched off. Ask your organisation’s administrator to switch it back on.',
  account_disabled:
    'This account has been switched off. Ask your organisation’s administrator to switch it back on.',
  session_revoked: 'You were signed out because this account’s password or access changed. Sign in again.',
}

export function loginErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  return MESSAGES[code] ?? 'Sign-in did not finish. Try again.'
}
