// Refocus 4G.1: the audit package carries typed records (facts and events) in
// format version 2, and a package made before that still verifies.
import v1 from './fixtures/package-v1.json'
import { generateAuditPackage, AUDIT_PACKAGE_FORMAT } from '../generator'
import { verifySubmittedPackage } from '../verify-submitted'

process.env.AUDIT_CHAIN_SECRET = 'audit-package-fixture-secret'

const record = {
  id: 'rec-1',
  entityId: 'entity-1',
  domain: 'ENERGY',
  fieldName: 'total_consumption_kwh',
  value: 173700,
  unit: 'mj',
  trustTier: 'A' as const,
  confidenceScore: 0.97,
  sourceText: 'Total 48,250 kWh',
  periodStart: new Date('2026-03-01T00:00:00Z'),
  periodEnd: new Date('2026-03-31T00:00:00Z'),
  extractionMethod: 'DOCUMENT_AI',
  documentId: 'doc-1',
  auditHash: 'a'.repeat(64),
}
const fact = {
  id: 'fact-1',
  entityId: 'entity-1',
  documentId: 'doc-1',
  eventId: 'ev-1',
  name: 'supplier_name',
  valueType: 'TEXT',
  value: 'Severn Valley Energy',
  currency: null,
  trustTier: 'A' as const,
  sourceText: 'Severn Valley Energy',
  auditHash: 'b'.repeat(64),
}
const event = {
  id: 'ev-1',
  entityId: 'entity-1',
  documentId: 'doc-1',
  kind: 'BILL',
  identity: 'bill:SVE-778120',
  lineIndex: null,
  periodStart: '2026-03-01T00:00:00.000Z',
  periodEnd: '2026-03-31T00:00:00.000Z',
  auditHash: 'c'.repeat(64),
}
const v2 = () =>
  generateAuditPackage({
    entityId: 'entity-1',
    entityName: 'Midland Precision Engineering Ltd',
    periodStart: new Date('2026-03-01T00:00:00Z'),
    periodEnd: new Date('2026-03-31T00:00:00Z'),
    generatedAt: new Date('2026-04-02T09:00:00Z'),
    dataRecords: [record],
    sourceDocuments: [],
    crossValidationResults: [],
    facts: [fact],
    events: [event],
  })

it('a package made before format 2 still verifies, unchanged', () => {
  const verdict = verifySubmittedPackage(v1)
  expect(verdict).toMatchObject({ ok: true, contentsMatchHash: true })
})

it('a format 2 package carries its facts and events, and verifies', () => {
  const pkg = v2()
  expect(AUDIT_PACKAGE_FORMAT).toBe(2)
  expect(pkg.formatVersion).toBe(2)
  expect(pkg.facts).toEqual([fact])
  expect(pkg.events).toEqual([event])
  expect(pkg.merkle.leafCount).toBe(3)
  expect(verifySubmittedPackage(JSON.parse(JSON.stringify(pkg)))).toMatchObject({
    ok: true,
    contentsMatchHash: true,
  })
})

it('changing a fact, or removing the version to pass it off as format 1, is caught', () => {
  const changed = JSON.parse(JSON.stringify(v2()))
  changed.facts[0].value = 'Another Supplier Ltd'
  expect(verifySubmittedPackage(changed)).toMatchObject({ ok: true, contentsMatchHash: false })

  const stripped = JSON.parse(JSON.stringify(v2()))
  delete stripped.formatVersion
  delete stripped.facts
  delete stripped.events
  expect(verifySubmittedPackage(stripped)).toMatchObject({ ok: true, contentsMatchHash: false })
})

it('a format it does not know is refused, not guessed', () => {
  expect(verifySubmittedPackage({ ...JSON.parse(JSON.stringify(v2())), formatVersion: 3 })).toEqual({
    ok: false,
    reason: 'malformed',
  })
})
