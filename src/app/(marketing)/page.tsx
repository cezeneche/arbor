import type { Metadata } from 'next'
import Link from 'next/link'
import { RecordExample } from '@/components/marketing/RecordExample'
import { pilotRequestHref } from '@/lib/marketing/pilot'
import { readingCopy } from '@/lib/marketing/reading'

export const metadata: Metadata = {
  title: 'Arbor | Operational records you can reuse',
  description: `Upload the bills, invoices and production logs you already have. ${readingCopy().reads}, shows where each one came from, and keeps them ready to share when a customer asks.`,
}

const workflow = [
  {
    title: 'Bring your documents together',
    body: 'Upload supported bills, invoices, production logs and other operational documents.',
  },
  {
    title: 'Extract and review figures',
    body: 'Arbor reads the fields and shows where each came from. Nothing is stored until you have checked it, and anything it was unsure of is pointed out.',
  },
  {
    title: 'Keep a usable record',
    body: 'Each figure carries a label for the evidence behind it, and keeps its source and correction history.',
  },
  {
    title: 'Share with permission',
    body: 'Give customers access to the records they need, with the evidence labels attached.',
  },
]

const tiers = [
  {
    name: 'Verified',
    className: 'verified',
    body: 'Read from a source document and confirmed through review.',
  },
  {
    name: 'Declared',
    className: 'declared',
    body: 'Entered or imported by you, or read from a document without meeting the Verified requirements.',
  },
  {
    name: 'Estimated',
    className: 'estimated',
    body: 'A published reference value used where no measured figure exists, with its source cited.',
  },
]

const domains = [
  { name: 'Energy', examples: 'Electricity and fuel statements' },
  { name: 'Materials', examples: 'Purchased inputs and feedstocks' },
  { name: 'Production', examples: 'Output and batch logs' },
  { name: 'Logistics', examples: 'Freight and delivery records' },
  { name: 'Emissions', examples: 'Measured and estimated figures' },
  { name: 'Agriculture', examples: 'Land and crop records' },
  { name: 'Waste and water', examples: 'Usage and disposal records' },
  { name: 'Compliance', examples: 'Permits and test results' },
]

export default function HomePage() {
  return (
    <>
      <section className="mk-hero">
        <div className="mk-container">
          <div className="mk-opening">
            <div>
              <span className="mk-eyebrow mk-eyebrow-light">For manufacturers, suppliers and producers</span>
              <h1>Find a figure once. Use it for every customer who asks.</h1>
            </div>
            <div>
              <p>
                Upload the bills, invoices and production logs you already have. {readingCopy().reads}, shows
                the words each one was read from, and keeps them ready to share when a customer asks.
              </p>
              <div className="mk-actions">
                <a className="mk-button mk-button-light" href={pilotRequestHref('supplier')}>
                  Request pilot access
                </a>
                <Link className="mk-button mk-button-outline-light" href="/how-it-works">
                  See how it works
                </Link>
              </div>
              <span className="mk-hero-note">Private pilot · Access by invitation</span>
            </div>
          </div>
          <RecordExample />
        </div>
      </section>

      <section className="mk-notice" aria-label="CBAM for importers">
        <div className="mk-container mk-notice-inner">
          <p>
            <strong>Importing steel, aluminium, cement, fertilisers or hydrogen?</strong> UK CBAM charges
            begin on 1 January 2027. Arbor prepares your UK and EU CBAM figures from your customs declarations
            and supplier data, with every figure traceable to its source.
          </p>
          <Link className="mk-text-link" href="/cbam-compliance">
            CBAM for importers <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-statement">
          <h2>The next request should not start from zero.</h2>
          <div>
            <p>
              A customer asks for last quarter’s electricity use. Your team finds the bill, copies the figure
              into a questionnaire and sends it. Months later, another customer asks for the same period in a
              different format.
            </p>
            <p>
              With Arbor, the second request starts from the figure already on file, beside the bill it was
              read from and a label saying how well it is backed. Your team checks it and sends it.
            </p>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-warm" id="workflow">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>Four steps, once per document.</h2>
            <p>
              Anything Arbor is unsure of waits for you to check it, and every figure keeps its label when you
              share it.
            </p>
            <Link className="mk-text-link" href="/how-it-works">
              How it works in detail <span aria-hidden="true">→</span>
            </Link>
          </div>
          <ol className="mk-steps">
            {workflow.map(step => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mk-section mk-section-sage">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>Three labels, so nobody mistakes an estimate for a measurement.</h2>
            <p>
              Each label says what sits behind a figure: its source and whether it was reviewed.{' '}
              <Link href="/how-it-works#limits">What labels don’t claim</Link>.
            </p>
          </div>
          <dl className="mk-rows">
            {tiers.map(tier => (
              <div key={tier.name}>
                <dt>
                  <span className={`mk-tier-pill mk-tier-${tier.className}`}>{tier.name}</span>
                </dt>
                <dd>{tier.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>For the supplier answering, and the customer asking.</h2>
          </div>
          <div className="mk-audience-grid">
            <article className="mk-audience-card">
              <span className="mk-eyebrow">For suppliers</span>
              <h3>Answer from what you already hold.</h3>
              <p>
                Upload the documents you already keep. Check anything Arbor is unsure of, correct what is
                wrong, and share records when a customer asks.
              </p>
              <a className="mk-text-link" href={pilotRequestHref('supplier')}>
                Request supplier pilot access <span aria-hidden="true">→</span>
              </a>
            </article>
            <article className="mk-audience-card mk-audience-card-dark">
              <span className="mk-eyebrow mk-eyebrow-light">For buyers</span>
              <h3>See what backs each figure you receive.</h3>
              <p>
                Send suppliers a request for the figures you need. For each record they share, you see whether
                it was read from a document, declared or estimated.
              </p>
              <a className="mk-text-link" href={pilotRequestHref('buyer')}>
                Request buyer pilot access <span aria-hidden="true">→</span>
              </a>
            </article>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-warm mk-section-quiet">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>Eight kinds of data, each kept in its place.</h2>
            <p>
              Arbor files every figure under one of eight headings, so you can find it again. You never sort
              anything yourself. Which figures Arbor can read depends on the document.
            </p>
          </div>
          <div className="mk-domain-grid mk-stacked-grid">
            {domains.map(domain => (
              <div className="mk-domain-row" key={domain.name}>
                <strong>{domain.name}</strong>
                <span>{domain.examples}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-close">
        <div className="mk-container mk-close-inner">
          <div>
            <h2>Answer your next customer request from records you already hold.</h2>
            <p>Tell us which documents you keep and which requests you get. Pilot access is by invitation.</p>
          </div>
          <a className="mk-button mk-button-light" href={pilotRequestHref()}>
            Request pilot access
          </a>
        </div>
      </section>
    </>
  )
}
