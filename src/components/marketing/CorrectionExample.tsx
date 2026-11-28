// A figure typed in by hand, then replaced by the one read from the bill. Both
// records stay, each with the label it was written with.

export function CorrectionExample() {
  return (
    <div className="mk-history">
      <p className="mk-example-label">Illustrative example</p>
      <ol>
        <li>
          <div className="mk-history-head">
            <strong>12,480 kWh</strong>
            <span className="mk-tier-pill mk-tier-verified">Verified</span>
          </div>
          <p>Current. Read from the April statement and confirmed on review.</p>
        </li>
        <li>
          <div className="mk-history-head">
            <s>12,408 kWh</s>
            <span className="mk-tier-pill mk-tier-declared">Declared</span>
          </div>
          <p>Replaced, and kept in the history. Entered by hand before the statement was uploaded.</p>
        </li>
      </ol>
    </div>
  )
}
