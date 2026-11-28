import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Security | Arbor',
  description:
    'How Arbor protects your records: access grants, required two-factor sign-in for administrators, encrypted connections and backups, and a signed audit chain.',
}

const nav = [
  ['access', 'Who can see what'],
  ['signin', 'Signing in'],
  ['data', 'Your data in transit and at rest'],
  ['integrity', 'Changes to records'],
  ['monitoring', 'Monitoring'],
  ['assurance', 'For security reviews'],
  ['disclosure', 'Report a vulnerability'],
] as const

export default function SecurityPage() {
  return (
    <div className="mk-doc-page">
      <header className="mk-page-intro">
        <div className="mk-container">
          <span className="mk-eyebrow">Security</span>
          <h1>How Arbor protects your records.</h1>
          <p>
            What is in place today, in plain terms. If your security review needs more detail, write to us and
            we will answer with what exists now, not what is planned.
          </p>
        </div>
      </header>
      <div className="mk-container mk-doc-layout">
        <nav aria-label="On this page" className="mk-doc-nav">
          <strong>On this page</strong>
          {nav.map(([id, label]) => (
            <a href={`#${id}`} key={id}>
              {label}
            </a>
          ))}
        </nav>
        <div className="mk-doc-content">
          <section id="access">
            <h2>Who can see what</h2>
            <p>
              Each organisation&apos;s records are its own. People in an organisation have a role:
              administrator, contributor, viewer, verifier or auditor. A buyer sees a supplier&apos;s records
              only when the supplier grants access, for the kinds of data and the period the supplier chooses,
              and the supplier can remove that access at any time.
            </p>
            <p>
              Removing access stops any further reads through Arbor. Copies downloaded from Arbor are outside
              its control, so a buyer who exported records before access was removed still has that copy.
            </p>
          </section>
          <section id="signin">
            <h2>Signing in</h2>
            <p>
              Two-factor sign-in is required for every administrator. Passwords are stored only as a salted
              hash. Failed sign-in attempts are limited, and resetting a password signs the account out
              everywhere. Organisations that use single sign-on can connect their own identity provider.
            </p>
            <p>
              API keys belong to one organisation and are either read-only or read and write. A key&apos;s
              secret is shown once, when it is made, and is stored only as a hash.
            </p>
          </section>
          <section id="data">
            <h2>Your data in transit and at rest</h2>
            <p>
              Connections to the database are encrypted, and the server checks the database&apos;s certificate
              before it sends anything. Uploaded documents are kept in private storage and are opened only for
              people with permission to see them.
            </p>
            <p>
              Every night the database and the uploaded documents are backed up, encrypted with a key held
              only by Arbor, to storage with a different provider in the EU. Each night&apos;s database backup
              is restored into a separate database and checked, so we know it can be restored.
            </p>
          </section>
          <section id="integrity">
            <h2>Changes to records</h2>
            <p>
              A stored figure is never overwritten. A correction is a new record that replaces the old one,
              and both stay in the history. Every record is linked into a signed audit chain, so a change made
              to a past record outside Arbor shows up when the chain is checked. Audit packages carry proofs
              that anyone can check without an Arbor account.
            </p>
            <p>
              The chain shows what was submitted, when and by whom. Arbor does not check that a document is
              accurate, or that it reflects what a supplier actually did.
            </p>
          </section>
          <section id="monitoring">
            <h2>Monitoring</h2>
            <p>
              Errors are reported to us as they happen, to a monitoring service in the EU (Frankfurt). The
              reports carry no request bodies, cookies, user details or extracted figures, and links that
              contain an access token are masked first.
            </p>
          </section>
          <section id="assurance">
            <h2>For security reviews</h2>
            <p>
              Our <a href="/legal/privacy">Privacy Policy</a> lists the services that process data for us. For
              hosting regions, contractual safeguards or anything this page does not cover, write to{' '}
              <a href="mailto:security@arbor.io">security@arbor.io</a>.
            </p>
            <p>
              The <a href="/legal/dpa">Data Processing Agreement</a> is a draft. We agree its final terms with
              each customer before it is signed.
            </p>
          </section>
          <section id="disclosure">
            <h2>Report a vulnerability</h2>
            <p>
              Send a suspected vulnerability to <a href="mailto:security@arbor.io">security@arbor.io</a> with
              the affected area and the steps to reproduce it. Please do not include customer data or secrets
              in the report.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
