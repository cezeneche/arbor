import type { Metadata } from 'next'
import { aiEnabled } from '@/lib/ai/switch'
import Link from 'next/link'
import { CbamExample } from '@/components/marketing/CbamExample'
import { pilotRequestHref } from '@/lib/marketing/pilot'

export const metadata: Metadata = {
  title: 'CBAM returns for importers | Arbor',
  description:
    'Prepare UK and EU CBAM figures from your customs declarations and supplier data, with every figure traceable to its source. Arbor prepares; you submit.',
}

const request = pilotRequestHref('importer')

const dates = [
  { name: '1 January 2027', detail: 'UK CBAM charges begin on covered goods imported from this date.' },
  { name: '31 January 2028', detail: 'Last date to register with HMRC for the first year.' },
  { name: '31 May 2028', detail: 'The first UK return and payment are due, covering all of 2027.' },
  { name: 'From 2028', detail: 'UK returns move to a quarterly cycle.' },
]

const steps = [
  {
    number: '1',
    title: 'Upload your customs declarations',
    body: 'Arbor reads each goods line (commodity code, net mass, country of origin and installation) and shows the text it read each figure from.',
    detail:
      'You confirm the figures before a case is opened. A six-digit code or a missing field is flagged, not guessed.',
  },
  {
    number: '2',
    title: 'Collect emissions from your suppliers',
    body: 'Send a supplier a secure form for the emissions figure a goods line needs. They fill it in without creating an account.',
    detail:
      'Where no supplier figure is available, the published default value can be applied, and the case shows which method each line uses.',
  },
  {
    number: '3',
    title: 'Back the figures with evidence',
    body: 'Attach an accredited verifier’s statement to a supplier’s figure, and claim relief for carbon price already paid in the country of origin under a recognised scheme.',
    detail:
      'Relief only counts once the verifier’s statement for the claim is attached, and it is capped at the CBAM charge on those goods.',
  },
  {
    number: '4',
    title: 'Prepare the return',
    body: 'Arbor prepares the UK return, by consignment and goods line, as a document and a data file, and the figures for your EU declaration, in an XML file, for your declarant to enter in the EU registry.',
    detail: 'Arbor does not submit to HMRC or the EU registry. You, or your agent, review and submit.',
  },
]

const evidence = [
  {
    name: 'Why this number?',
    body: 'Open any weight or emissions figure to see the words on the document it was read from, and whether a person corrected it.',
  },
  {
    name: 'Supplier history.',
    body: 'A supplier’s figure is compared with the same installation’s earlier figures for the same goods, and flagged when it is far out of line.',
  },
  // Writing one takes AI, so it is offered only while AI is on.
  ...(aiEnabled()
    ? [
        {
          name: 'Audit narrative.',
          body: 'A written account of how the case’s figures were reached, checked against the figures themselves. When they disagree, it is flagged for review.',
        },
      ]
    : []),
]

const goods = [
  { name: 'Iron and steel', examples: 'UK and EU' },
  { name: 'Aluminium', examples: 'UK and EU' },
  { name: 'Cement', examples: 'UK and EU' },
  { name: 'Fertilisers', examples: 'UK and EU' },
  { name: 'Hydrogen', examples: 'UK and EU' },
  { name: 'Electricity', examples: 'EU only' },
]

export default function CbamCompliancePage() {
  return (
    <>
      <section className="mk-page-intro">
        <div className="mk-container">
          <div className="mk-opening">
            <div>
              <span className="mk-eyebrow">For importers</span>
              <h1>Your CBAM return, from the documents you already have.</h1>
            </div>
            <div>
              <p>
                UK CBAM charges begin on 1 January 2027, and the first return is due on 31 May 2028. Arbor
                turns your customs declarations and supplier emissions data into the figures your UK and EU
                returns need, with every figure traceable to where it came from.
              </p>
              <div className="mk-actions">
                <a className="mk-button mk-button-navy" href={request}>
                  Request pilot access
                </a>
                <Link className="mk-text-link" href="#how">
                  See how it works <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
          <CbamExample />
        </div>
      </section>

      <section className="mk-section mk-section-quiet">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>What is due, and when.</h2>
            <p>
              Importers of iron and steel, aluminium, cement, fertilisers and hydrogen above HMRC’s
              registration threshold pay a charge on the carbon embedded in those goods. The figures come from
              customs entries you hold and from suppliers who may not have them ready.
            </p>
          </div>
          <div>
            <dl className="mk-rows">
              {dates.map(d => (
                <div key={d.name}>
                  <dt>{d.name}</dt>
                  <dd>{d.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="mk-step-note">
              Dates from HMRC’s published guidance. EU importers of more than 50 tonnes a year need authorised
              declarant status and make an annual declaration; check the European Commission’s guidance for
              current EU deadlines.
            </p>
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-warm" id="how">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>What Arbor does with each customs entry.</h2>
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

      <section className="mk-section">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>See the source behind each figure.</h2>
            <p>
              When HMRC, an auditor or your own finance team asks where a number came from, the answer is in
              the case.
            </p>
          </div>
          <div className="mk-prose">
            {evidence.map(item => (
              <p key={item.name}>
                <strong>{item.name}</strong> {item.body}
              </p>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section mk-section-sage mk-section-quiet">
        <div className="mk-container mk-editorial-grid">
          <div>
            <h2>The UK and EU cover the same five sectors; the EU adds electricity.</h2>
            <p>
              Arbor calculates each regime under its own rules. The UK charges direct emissions only; an
              importer into both gets a separate calculation for each.
            </p>
          </div>
          <div className="mk-domain-grid">
            {goods.map(g => (
              <div className="mk-domain-row" key={g.name}>
                <strong>{g.name}</strong>
                <span>{g.examples}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-close">
        <div className="mk-container mk-close-inner">
          <div>
            <h2>Start with this year’s imports.</h2>
            <p>Tell us what you import, where from, and whether you file in the UK, the EU or both.</p>
          </div>
          <a className="mk-button mk-button-light" href={request}>
            Request pilot access
          </a>
        </div>
      </section>
    </>
  )
}
