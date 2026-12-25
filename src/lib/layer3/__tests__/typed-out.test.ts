// Refocus 4G.1: typed records leave arbor with the figures they belong to, and
// never more. A fact goes out only where the records it describes go out:
// - a fact of a line (a product's description, a row's supplier) with that line's figures;
// - a fact of the document as a whole (its supplier, its number) with any of its figures.
// A grant to energy figures therefore never shows a materials line's description.
import { factsGoingOut, type OutFact } from '../typed-out'

const fact = (id: string, documentId: string | null, eventId: string | null, rowLevel: boolean): OutFact => ({
  id,
  documentId,
  eventId,
  rowLevel,
  name: 'x',
})

const facts = [
  fact('doc-supplier', 'd1', 'e-doc', false),
  fact('line-1-desc', 'd1', 'e-line-1', true),
  fact('line-2-desc', 'd1', 'e-line-2', true),
  fact('other-doc', 'd2', 'e-d2', false),
  fact('no-document', null, null, false),
]

it('a document-level fact goes with any of its document’s figures', () => {
  const out = factsGoingOut(facts, [{ documentId: 'd1', eventId: 'e-line-1' }])
  expect(out.map(f => f.id)).toEqual(['doc-supplier', 'line-1-desc'])
})

it('a line’s fact goes only with that line’s figures', () => {
  const out = factsGoingOut(facts, [{ documentId: 'd1', eventId: 'e-line-2' }])
  expect(out.map(f => f.id)).toEqual(['doc-supplier', 'line-2-desc'])
})

it('nothing goes with no figures, and another document’s facts never go', () => {
  expect(factsGoingOut(facts, [])).toEqual([])
  expect(factsGoingOut(facts, [{ documentId: 'd2', eventId: null }]).map(f => f.id)).toEqual(['other-doc'])
})

it('a fact with no document never goes with figures', () => {
  expect(factsGoingOut(facts, [{ documentId: null, eventId: null }])).toEqual([])
})
