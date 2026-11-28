'use client'

import { useId, useState } from 'react'

export function RecordExample() {
  const [showMeaning, setShowMeaning] = useState(false)
  const meaningId = useId()

  return (
    <div className="mk-example" role="group" aria-label="Illustrative document-to-record example">
      <p className="mk-example-label">Illustrative example</p>
      <div className="mk-example-content">
        <div className="mk-example-document">
          <div className="mk-example-document-head">
            <strong>Electricity statement</strong>
            <span>Example supplier · April 2026</span>
          </div>
          <div className="mk-example-row">
            <span>Site</span>
            <span className="mk-source">North Works</span>
          </div>
          <div className="mk-example-row">
            <span>Billing period</span>
            <span className="mk-source">1–30 Apr 2026</span>
          </div>
          <div className="mk-example-row mk-example-highlight">
            <span>Electricity used</span>
            <span className="mk-source">12,480 kWh</span>
          </div>
          <div className="mk-example-row">
            <span>Reading</span>
            <span className="mk-source">Actual reading</span>
          </div>
        </div>
        <div className="mk-example-connector" aria-hidden="true">
          →
        </div>
        <div className="mk-example-record">
          <div className="mk-example-record-head">
            <span>Electricity consumption, April 2026</span>
            <span className="mk-tier-pill mk-tier-verified">Verified</span>
          </div>
          <strong className="mk-example-value">
            12,480 <small>kWh</small>
          </strong>
          <p className="mk-example-read">
            Read from <q className="mk-source">“Electricity used: 12,480 kWh”</q>
          </p>
          <button
            type="button"
            className="mk-example-toggle"
            aria-expanded={showMeaning}
            aria-controls={meaningId}
            onClick={() => setShowMeaning(value => !value)}
          >
            What Verified means
          </button>
          <p id={meaningId} className="mk-example-meaning" hidden={!showMeaning}>
            The figure was read from the statement and confirmed on review, so it matches its source document.
            It is not an audit of the site’s electricity use.
          </p>
        </div>
      </div>
    </div>
  )
}
