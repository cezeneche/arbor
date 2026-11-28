import type { Metadata } from 'next'
import Link from 'next/link'
import { CorrectionExample } from '@/components/marketing/CorrectionExample'
import { pilotRequestHref } from '@/lib/marketing/pilot'

export const metadata: Metadata = {
  title: 'How Arbor works',
  description:
    'See how Arbor extracts operational figures, handles review, keeps evidence-quality labels visible and shares records with permission.',
}

const steps = [
  {
    number: '1',
    title: 'Upload a supported document',
    body: 'Choose what kind of document it is and upload a PDF, JPEG or PNG of up to 50 MB. Add the reporting period if the document does not make it clear.',
    detail: 'Electricity bills, freight invoices and production logs are typical examples.',
  },
  {
    number: '2',
    title: 'Review what was extracted',
    body: 'Arbor finds the figures, keeps the words each was read from, and marks anything it is unsure of, or any page that was hard to read, for you to check.',
    detail:
      'Each field shows the text it was read from and how clearly it was read. Anything uncertain is flagged for you to check.',
  },
  {
    number: '3',
    title: 'Keep a labelled record',
    body: 'A clear document can be saved straight away as Declared. Anything else waits for your review before it is saved. The label each figure gets follows fixed rules; nobody picks it.',
    detail:
      'When a figure is corrected, a new record supersedes the earlier one. The change history remains available within the account’s retention rules.',
  },
  {
    number: '4',
    title: 'Share what you choose',
    body: 'A buyer sees the records you give them access to, with each label and source. The same records answer the next request, in whatever format it asks for.',
    detail: 'Labels travel with every record Arbor shares or exports.',
  },
]

const tiers = [
  {
    name: 'Verified',
    style: 'verified',
    example: 'Read from a source document and confirmed through review.',
  },
  {
    name: 'Declared',
    style: 'declared',
    example:
      'Entered or imported by you, or read from a document without meeting the Verified requirements. It can still link to its source.',
  },
  {
    name: 'Estimated',
    style: 'estimated',
    example: 'A published reference value used where no measured figure exists, with its source cited.',
  },
]

export default function HowItWorksPage() {
  return (
    <>
      <section className="mk-page-intro">
        <div className="mk-container mk-opening">
          <h1>How a document becomes a figure you can share.</h1>
          <div>
            <p>
              Arbor reads the document, you check what it found, and the figure is kept with its label and the
              words it was read from, ready for any customer you choose to share it with.
            </p>
            <a className="mk-text-link" href={pilotRequestHref()}>
              Request pilot access <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>Four steps. The label on each figure shows what backs it.</h2>
          </div>
          <div className="mk-detailed-steps">
            {steps.map(step => (
              <article className="mk-detailed-step" key={step.number}>
                <span className="mk-detailed-number">{step.number}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                  <p className="mk-step-note">{step.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-sage">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>What each label tells you.</h2>
            <p>
              The label belongs to the record and can change only through a new qualifying record, such as
              after further evidence and review. It is not a user-selected badge.
            </p>
          </div>
          <dl className="mk-rows">
            {tiers.map(tier => (
              <div key={tier.name}>
                <dt>
                  <span className={`mk-tier-pill mk-tier-${tier.style}`}>{tier.name}</span>
                </dt>
                <dd>{tier.example}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>A record can change without losing its history.</h2>
            <p>
              If a figure needs correction, Arbor creates a new record that supersedes it. You can see the
              current value and every earlier one.
            </p>
            <p>
              An HMAC audit chain links stored records, so a change to a historical record is detected when
              the chain is checked. Audit packages carry their own inclusion proofs.
            </p>
            <Link className="mk-text-link" href="/security">
              Read about security <span aria-hidden="true">→</span>
            </Link>
          </div>
          <CorrectionExample />
        </div>
      </section>

      <section className="mk-section mk-section-warm" id="limits">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>What labels and checks don’t claim.</h2>
          </div>
          <div className="mk-editorial-copy">
            <ul className="mk-limits">
              <li>
                A label describes the evidence and review behind a figure. It is not an audit of the activity
                the figure records.
              </li>
              <li>A confidence score says how clearly a field was read, not whether the figure is true.</li>
              <li>A supported document type does not mean every figure in it is read.</li>
              <li>
                The audit chain detects changes to records inside Arbor. It cannot show that a source document
                was accurate.
              </li>
              <li>
                Labels travel with Arbor’s exports, but a copy changed after download is outside Arbor’s
                control.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mk-close">
        <div className="mk-container mk-close-inner">
          <div>
            <h2>See whether your documents fit.</h2>
            <p>
              Tell us what you need to extract and which requests you need to answer. We can discuss pilot
              access and supported workflows.
            </p>
          </div>
          <a className="mk-button mk-button-light" href={pilotRequestHref()}>
            Request pilot access
          </a>
        </div>
      </section>
    </>
  )
}
