import type { Metadata } from 'next'
import Link from 'next/link'
import { pilotRequestHref } from '@/lib/marketing/pilot'

export const metadata: Metadata = {
  title: 'About Arbor',
  description:
    'Why we built Arbor: suppliers answer the same data requests again and again, from documents they already hold.',
}

const principles = [
  {
    title: 'Evidence stays close',
    body: 'A figure read from a document keeps the words it was read from, and every figure carries a label saying how well it is backed.',
  },
  {
    title: 'Corrections stay visible',
    body: 'A correction is a new record that replaces the old one. The old value stays in the history, so anyone can see what changed.',
  },
  {
    title: 'The supplier chooses access',
    body: 'Buyers see only the records a supplier shares with them. A copy a buyer downloads is outside Arbor’s control.',
  },
]

export default function AboutPage() {
  return (
    <>
      <section className="mk-hero mk-about-hero">
        <div className="mk-container">
          <span className="mk-eyebrow mk-eyebrow-light">About Arbor</span>
          <h1>Answer each data request once.</h1>
          <p>
            Suppliers are asked for the same figures again and again, and those figures already exist in their
            bills, production logs and invoices. Arbor reads them once and keeps them, with their sources,
            ready for the next request.
          </p>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-editorial-grid">
          <div>
            <span className="mk-eyebrow">Our purpose</span>
            <h2>Stop finding and copying the same figures for every customer.</h2>
          </div>
          <div className="mk-editorial-copy">
            <p>
              Several customers ask for the same electricity or production figure, each in their own format.
              Copying it out again each time takes hours, and after a few rounds nobody can say which bill it
              came from.
            </p>
            <p>
              Arbor keeps each figure with its label and, where it came from a document, the words it was read
              from. The next answer starts from a figure your team can check, not from a search through the
              files.
            </p>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-warm">
        <div className="mk-container">
          <div className="mk-section-head">
            <span className="mk-eyebrow">What we build</span>
            <h2>Your business figures and their source documents, kept together.</h2>
            <p>
              Arbor reads the figures in your documents, stores each with a label, and shares them only with
              the customers you choose. AI reads the documents and helps answer questions about your records;
              answering a question never changes a record.
            </p>
          </div>
          <div className="mk-about-boundary">
            <div>
              <strong>What Arbor helps with</strong>
              <p>
                Collecting documents, checking figures, keeping a history of corrections, and answering
                customer requests from records you have already checked.
              </p>
            </div>
            <div>
              <strong>What a label means</strong>
              <p>
                A label describes the evidence and review behind a figure, not an audit of the activity
                itself. <Link href="/how-it-works#limits">What labels don’t claim</Link>.
              </p>
            </div>
            <div>
              <strong>CBAM returns</strong>
              <p>
                For importers, Arbor prepares UK and EU CBAM figures and returns from customs declarations and
                supplier data. Arbor prepares; the importer submits.{' '}
                <Link href="/cbam-compliance">CBAM for importers</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-sage">
        <div className="mk-container">
          <div className="mk-section-head">
            <span className="mk-eyebrow">Our principles</span>
            <h2>What we hold ourselves to.</h2>
          </div>
          <div className="mk-tier-grid">
            {principles.map(item => (
              <article className="mk-tier-card" key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-editorial-grid">
          <div>
            <span className="mk-eyebrow">Get in touch</span>
            <h2>Tell us what you need.</h2>
          </div>
          <div className="mk-editorial-copy">
            <p>
              Whether you answer data requests, send them, or need them for research or policy, tell us which
              documents and requests you deal with and we will say whether the pilot fits.
            </p>
            <div className="mk-about-contacts">
              <a href="mailto:hello@arbor.io">General enquiries · hello@arbor.io</a>
              <a href="mailto:legal@arbor.io">Legal and data · legal@arbor.io</a>
            </div>
            <Link className="mk-button mk-button-navy" href={pilotRequestHref()}>
              Request pilot access
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
