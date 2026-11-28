import type { Metadata } from 'next'
import { InstitutionalEnquiryForm } from '@/components/marketing/InstitutionalEnquiryForm'

export const metadata: Metadata = {
  title: 'Institutional and research enquiries | Arbor',
  description:
    'Explore possible institutional uses of evidence-labelled operational records and sector benchmark data with Arbor.',
}

const offer = [
  {
    title: 'Document-backed records',
    body: 'Document-derived records link operational figures to available source text from bills, production logs, invoices, and certificates. A source link does not independently verify the underlying claim.',
  },
  {
    title: 'Sector benchmarks',
    body: 'Sector statistics use opted-in supplier data and require at least 10 qualifying entities per benchmark cell. Coverage depends on available data; contact us to discuss your requirements.',
  },
  {
    title: 'Evidence-quality labels',
    body: 'Verified records meet source and review requirements. Declared records include self-reported figures and document-derived figures that have not met those requirements. Estimated records use reference values. These labels describe evidence quality, not independent assurance.',
  },
]

const uses = [
  {
    label: 'CBAM compliance',
    text: 'Comparing the embedded emissions importers declare with the supplier records behind them, each labelled by how well it is backed.',
  },
  {
    label: 'Supply chain due diligence',
    text: 'Seeing, sector by sector, how much supplier data is read from documents and how much is declared or estimated.',
  },
  {
    label: 'Benchmark research',
    text: 'Sector figures for energy, water and emissions, shown only where at least 10 organisations in a sector have opted in.',
  },
  {
    label: 'Audit and verification',
    text: 'Auditors reading records linked to the documents they came from, instead of a folder of PDFs.',
  },
]

export default function InstitutionalPage() {
  return (
    <>
      <section className="mk-page-intro">
        <div className="mk-container">
          <span className="mk-eyebrow">For governments, regulators, and institutional partners</span>
          <h1>Operational data for research and institutional use</h1>
          <p>
            Arbor is an operational data platform. Manufacturers and suppliers upload production documents.
            The platform extracts and stores operational figures with evidence-quality labels.
            Document-derived records include available source evidence; declared and estimated figures are
            labelled separately.
          </p>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-columns">
          {offer.map(item => (
            <div key={item.title}>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mk-section mk-section-warm">
        <div className="mk-container">
          <div className="mk-section-head">
            <h2>What we would explore with a partner</h2>
          </div>
          <div className="mk-domain-grid mk-stacked-grid">
            {uses.map(item => (
              <div className="mk-domain-row" key={item.label}>
                <strong>{item.label}</strong>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-container mk-form-column">
          <InstitutionalEnquiryForm />
        </div>
      </section>
    </>
  )
}
