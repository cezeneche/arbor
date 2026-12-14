// Refocus 4E.5: which records a supplier, product, site or reference covers.
// A value named on the document as a whole covers all its records; one named on
// a spreadsheet row or a line covers only that row's records.
import { scopeOf, scopeWhere, type ScopedFact } from '../record-scope'

const fact = (o: Partial<ScopedFact>): ScopedFact => ({
  documentId: 'doc-1',
  eventId: 'evt-1',
  rowLevel: false,
  name: 'supplier_name',
  valueText: 'Borusan Mannesmann',
  ...o,
})

it('takes every record of a document whose supplier matches', () => {
  const scope = scopeOf([fact({})], f => f.valueText === 'Borusan Mannesmann')
  expect(scope).toEqual({ documentIds: ['doc-1'], eventIds: [] })
})

it('takes only the matching rows of a spreadsheet with several suppliers', () => {
  const facts = [
    fact({ documentId: 'sheet', eventId: 'row-5', rowLevel: true }),
    fact({ documentId: 'sheet', eventId: 'row-6', rowLevel: true, valueText: 'Icdas Celik' }),
  ]
  expect(scopeOf(facts, f => f.valueText === 'Borusan Mannesmann')).toEqual({
    documentIds: [],
    eventIds: ['row-5'],
  })
})

it('builds a narrowing that matches by document or by row, and nothing when nothing matched', () => {
  expect(scopeWhere({ documentIds: ['doc-1'], eventIds: ['row-5'] })).toEqual({
    OR: [{ documentId: { in: ['doc-1'] } }, { eventId: { in: ['row-5'] } }],
  })
  expect(scopeWhere({ documentIds: [], eventIds: [] })).toEqual({ id: { in: [] } })
})
