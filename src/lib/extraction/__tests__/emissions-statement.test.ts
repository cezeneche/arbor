// Refocus 4E.2: a supplier's emissions statement is a document to read, not a
// calculation to run. Its emissions are stored as the supplier declares them;
// arbor never multiplies, adds or derives one.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readEmissionsStatement } from '../emissions-statement'
import type { Line } from '../page-lines'

function pagesOf(name: string): { lines: Line[] }[] {
  const text = readFileSync(join(__dirname, 'fixtures', 'goods-lines', `${name}.txt`), 'utf8')
  return text.split('\n---page---\n').map(page => ({
    lines: page
      .split('\n')
      .filter(l => l.trim())
      .map(l => l.split(' | ').map((t, i) => ({ text: t, x: i * 100, right: i * 100 + 90 }))),
  }))
}

const read = () => {
  const rows = readEmissionsStatement('CBAM_DECLARATION', pagesOf('05_supplier_emissions'))
  return (name: string) => rows.find(r => r.fieldName === name)
}

it('reads the emissions as the supplier declares them, with their units and source (case 05)', () => {
  const field = read()
  expect(field('embedded_emissions_tco2e')).toMatchObject({
    rawValue: '169.99',
    rawUnit: 'tCO2e',
    sourceText: 'Total direct embedded emissions: 169.99 tCO2e',
  })
  expect(field('embedded_emissions_per_tonne')).toMatchObject({ rawValue: '0.412', rawUnit: 'tCO2e/t' })
  expect(field('indirect_emissions_per_tonne')).toMatchObject({ rawValue: '0.291 tCO2e/t', rawUnit: null })
})

it('reads who declares them, for which period, and how they were measured', () => {
  const field = read()
  expect(field('operator_name')?.rawValue).toBe('Tosyalı Demir Çelik San. A.Ş.')
  expect(field('installation_name')?.rawValue).toBe('Osmaniye EAF Works (TR-OSM-0031)')
  expect(field('production_period_start')?.rawValue).toBe('1 January 2026')
  expect(field('production_period_end')?.rawValue).toBe('30 June 2026')
  expect(field('supporting_data_reference')?.rawValue).toBe('TOS/EM/2026/118')
  expect(field('calculation_methodology')?.rawValue).toMatch(/^actual data, installation-level monitoring/)
})

it('calculates nothing: no figure that is not printed on the page', () => {
  const rows = readEmissionsStatement('CBAM_DECLARATION', pagesOf('05_supplier_emissions'))
  const page = readFileSync(join(__dirname, 'fixtures', 'goods-lines', '05_supplier_emissions.txt'), 'utf8')
  for (const r of rows.filter(r => r.rawValue)) expect(page).toContain(r.rawValue!)
})

it('reads nothing from a document of another kind', () => {
  expect(readEmissionsStatement('SUPPLIER_INVOICE', pagesOf('05_supplier_emissions'))).toEqual([])
})
