import { formatRecordsAsCSV } from '../csv-formatter'
import type { ExportRecord } from '../csv-formatter'

const record: ExportRecord = {
  id: 'rec-1',
  domain: 'ENERGY',
  fieldName: 'electricity_kwh',
  value: 12500.5,
  unit: 'kWh',
  trustTier: 'A',
  confidenceScore: 0.95,
  periodStart: new Date('2026-01-01T00:00:00.000Z'),
  periodEnd: new Date('2026-03-31T23:59:59.000Z'),
  extractionMethod: 'DOCUMENT_AI',
  documentId: 'doc-123',
}

describe('formatRecordsAsCSV', () => {
  it('produces a header row as the first line', () => {
    // The definition columns are part of the contract, not an optional annex:
    // the agreed wording travels with every record exactly as trust tier does.
    const csv = formatRecordsAsCSV([record])
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe(
      'id,domain,fieldName,value,unit,trustTier,confidenceScore,periodStart,periodEnd,extractionMethod,sourceDocumentId,' +
        'definitionVersion,definitionLabel,definitionText,definitionBoundary,definitionSource,definitionAgreement,definitionAgreedVersion,' +
        // Refocus 4A.1: provenance PRD §20.2 requires, added at the end so existing imports keep working.
        'sourceText,submittedAt,auditReference,originalValue,originalUnit,' +
        // Refocus 4A.2: the trust label in plain words, on every row.
        'trustLabel',
    )
  })

  it('always includes trustTier in the output', () => {
    const csv = formatRecordsAsCSV([record])
    expect(csv).toContain('A')
  })

  it('produces one data row per record', () => {
    const csv = formatRecordsAsCSV([record, { ...record, id: 'rec-2' }])
    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(3) // header + 2 data rows
  })

  it('returns header only for an empty array', () => {
    const csv = formatRecordsAsCSV([])
    const lines = csv.split('\r\n')
    expect(lines).toHaveLength(1)
  })

  it('escapes commas inside field values', () => {
    const r: ExportRecord = { ...record, fieldName: 'energy,heat' }
    const csv = formatRecordsAsCSV([r])
    expect(csv).toContain('"energy,heat"')
  })

  it('escapes double-quotes inside field values', () => {
    const r: ExportRecord = { ...record, fieldName: 'energy "peak"' }
    const csv = formatRecordsAsCSV([r])
    expect(csv).toContain('"energy ""peak"""')
  })

  it('writes empty string for null documentId', () => {
    const r: ExportRecord = { ...record, documentId: null }
    const csv = formatRecordsAsCSV([r])
    const [header, row] = csv.split('\r\n')
    expect(row.split(',')[header.split(',').indexOf('sourceDocumentId')]).toBe('')
  })

  it('serialises Date objects to ISO strings', () => {
    const csv = formatRecordsAsCSV([record])
    expect(csv).toContain('2026-01-01T00:00:00.000Z')
  })
})

// Refocus 4A.1: safe to open in a spreadsheet, and carrying its provenance.
describe('a spreadsheet cannot be made to run anything', () => {
  const cells = (csv: string) => csv.split('\r\n')[1]

  it.each(['=HYPERLINK("http://x","y")', '+1+1', '-1+2', '@SUM(A1)', '\tcmd', '\rcmd'])(
    'writes text beginning %j as plain text',
    hostile => {
      const csv = formatRecordsAsCSV([{ ...record, sourceText: hostile }])
      expect(csv).toContain(`'${hostile.replace(/"/g, '""')}`)
      expect(csv).not.toMatch(new RegExp(`(^|,)"?${hostile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm'))
    },
  )

  it('keeps a negative number a number', () => {
    expect(cells(formatRecordsAsCSV([{ ...record, value: -5 }]))).toMatch(/,-5,/)
  })

  it('quotes a lone carriage return', () => {
    expect(formatRecordsAsCSV([{ ...record, sourceText: 'line one\rline two' }])).toContain(
      '"line one\rline two"',
    )
  })
})

describe('every record carries its provenance (PRD §20.2)', () => {
  const full = {
    ...record,
    value: -5,
    sourceText: 'Total consumption: 12,500.5 kWh',
    submittedAt: new Date('2026-04-02T09:30:00.000Z'),
    auditHash: 'ab12cd34',
    originalValue: 12500.5,
    originalUnit: 'kWh',
  }

  it('names the record, its document, source text, confidence, tier, submission and audit reference', () => {
    const [header, row] = formatRecordsAsCSV([full]).split('\r\n')
    const at = (name: string) => row.split(',')[header.split(',').indexOf(name)]
    expect(at('id')).toBe('rec-1')
    expect(at('sourceDocumentId')).toBe('doc-123')
    expect(row).toContain('"Total consumption: 12,500.5 kWh"')
    expect(at('confidenceScore')).toBe('0.95')
    expect(at('trustTier')).toBe('A')
    expect(row).toContain('2026-04-02T09:30:00.000Z')
    expect(row).toContain('ab12cd34')
    expect(row.endsWith(',12500.5,kWh,Verified')).toBe(true)
  })

  it('leaves the cells empty, not missing, for a record without them', () => {
    const [header, row] = formatRecordsAsCSV([record]).split('\r\n')
    expect(row.split(',').length).toBe(header.split(',').length)
  })
})
