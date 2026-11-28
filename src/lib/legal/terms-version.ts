// What a new organisation agrees to at signup (PRD §23.3), and which version.
// Recorded in the organisation's audit chain by createAccount. Change
// TERMS_VERSION whenever the Terms or Privacy Policy change in substance.

/** The Terms of Service "Last updated" date (src/app/(marketing)/legal/terms/page.tsx). */
export const TERMS_VERSION = 'terms-2026-06-01'

/** PRD §23.3, word for word. Shown beside the signup checkbox. */
export const ONBOARDING_ACKNOWLEDGEMENT =
  'Arbor organises and certifies your business documents. It does not check whether your documents are accurate. You are responsible for ensuring the information you submit is correct.'
