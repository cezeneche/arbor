// One goods line as a CBAM case holds it: each figure beside the words it was
// read from. The figures are illustrative; the shape is the product's
// (CbamWhyThisNumber, emissions-presenter). No rate or charge is shown.

const rows = [
  {
    figure: 'Commodity code',
    value: '7208 10 00',
    source: '“Commodity code: 72081000”',
    from: 'Customs declaration',
  },
  {
    figure: 'Net mass',
    value: '24,500 kg',
    source: '“Net mass (kg): 24500.000”',
    from: 'Customs declaration',
  },
  {
    figure: 'Country of origin',
    value: 'Türkiye',
    source: '“Country of origin: TR”',
    from: 'Customs declaration',
  },
  {
    figure: 'Direct emissions per tonne',
    value: '1.850 tCO2e',
    source: null,
    from: 'Entered by the supplier on Arbor’s form',
  },
]

export function CbamExample() {
  return (
    <div className="mk-trace">
      <table aria-label="Illustrative example: one goods line on a UK return, and where each figure came from">
        <caption className="mk-example-label">Illustrative example: one goods line on a UK return</caption>
        <thead>
          <tr>
            <th scope="col">Figure</th>
            <th scope="col">On the return</th>
            <th scope="col">Where it came from</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.figure}>
              <th scope="row">{row.figure}</th>
              <td className="mk-trace-value">{row.value}</td>
              <td>
                {row.source && <q className="mk-source">{row.source}</q>}
                <span className="mk-trace-from">{row.from}</span>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Embedded emissions</th>
            <td className="mk-trace-value">45.325 tCO2e</td>
            <td>
              24.5 tonnes × 1.850
              <span className="mk-trace-from">Direct emissions only, as the UK charges</span>
            </td>
          </tr>
        </tfoot>
      </table>
      <div className="mk-trace-axes">
        <p>
          Emissions method: <strong>Measured</strong>
        </p>
        <p>
          Evidence label: <span className="mk-tier-pill mk-tier-declared">Declared</span>
        </p>
        <p>
          The method says which emissions figure was used; the label says how well it is backed. Neither
          decides the other.
        </p>
      </div>
    </div>
  )
}
