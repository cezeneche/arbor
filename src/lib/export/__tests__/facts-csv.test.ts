// Refocus 4G.1: typed facts leave Arbor as a spreadsheet too, with their trust
// label in plain words on every row, and nothing a spreadsheet would run.
import { formatFactsAsCSV } from '../csv-formatter'

const fact = {
  id: 'f1',
  entityId: 'e1',
  documentId: 'd1',
  eventId: 'ev1',
  name: 'supplier_name',
  valueType: 'TEXT',
  value: 'Severn Valley Energy',
  currency: null,
  trustTier: 'A' as const,
  sourceText: 'Severn Valley Energy',
  auditHash: 'a'.repeat(64),
}

it('one row per fact, with its trust label in words', () => {
  const csv = formatFactsAsCSV([
    fact,
    {
      ...fact,
      id: 'f2',
      name: 'total_value',
      valueType: 'MONEY',
      value: '6738.0000',
      currency: 'GBP',
      trustTier: 'B',
    },
  ])
  const [header, ...rows] = csv.trim().split('\n')
  expect(header).toBe(
    'fact_id,document_id,name,value,currency,value_type,trust_tier,trust_label,source_text,audit_hash',
  )
  expect(rows[0]).toBe(
    `f1,d1,supplier_name,Severn Valley Energy,,TEXT,A,Verified,Severn Valley Energy,${'a'.repeat(64)}`,
  )
  expect(rows[1]).toContain(',6738.0000,GBP,MONEY,B,Declared,')
})

it('a value a spreadsheet would run as a formula is kept as text', () => {
  const csv = formatFactsAsCSV([{ ...fact, value: '=HYPERLINK("x")' }])
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
})
