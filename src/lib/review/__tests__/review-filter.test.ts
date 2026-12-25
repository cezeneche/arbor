// Refocus 4H.10 (owner, 25 December 2026): everything waiting for a person sits
// below the upload on Documents, with one dropdown to show a single kind of
// problem, duplicates among them, or a single kind of document.
import { MAY_REPEAT, reviewOptions, showsDocument, showsSavedFigures, parseShow } from '../review-filter'

const doc = (documentId: string, documentType: string, ...reasons: string[]) => ({
  documentId,
  documentType,
  reasons,
})
const entries = [
  doc('d1', 'ELECTRICITY_BILL', 'Figures to check'),
  doc('d2', 'ELECTRICITY_BILL', 'Same file as an earlier one', 'Figures to check'),
  doc('d3', 'FUEL_RECEIPT', MAY_REPEAT, 'Figures to check'),
  doc('d4', 'SUPPLIER_INVOICE', 'Could not be read: type it in'),
]

describe('reviewOptions', () => {
  it('offers everything, then each problem that is present, then each kind present, with counts', () => {
    expect(reviewOptions(entries, 2)).toEqual([
      { value: 'all', label: 'Everything waiting (6)' },
      { group: 'Problem', value: 'duplicates', label: 'Duplicates (2)' },
      { group: 'Problem', value: 'figures', label: 'Figures to check (3)' },
      { group: 'Problem', value: 'unreadable', label: 'Could not be read (1)' },
      { group: 'Problem', value: 'saved', label: 'Saved figures with a problem (2)' },
      { group: 'Kind of document', value: 'kind:ELECTRICITY_BILL', label: 'Electricity Bill (2)' },
      { group: 'Kind of document', value: 'kind:FUEL_RECEIPT', label: 'Fuel Purchase Receipt (1)' },
      { group: 'Kind of document', value: 'kind:SUPPLIER_INVOICE', label: 'Supplier Invoice (1)' },
    ])
  })

  it('offers only "everything" when nothing is waiting', () => {
    expect(reviewOptions([], 0)).toEqual([{ value: 'all', label: 'Everything waiting (0)' }])
  })
})

describe('what a choice shows', () => {
  const shown = (show: string) =>
    entries.filter(e => showsDocument(parseShow(show), e)).map(e => e.documentId)

  it('everything shows every document and the saved figures with a problem', () => {
    expect(shown('all')).toEqual(['d1', 'd2', 'd3', 'd4'])
    expect(showsSavedFigures(parseShow('all'))).toBe(true)
  })

  it('duplicates are a repeated file, or figures that may repeat ones already saved', () => {
    expect(shown('duplicates')).toEqual(['d2', 'd3'])
    expect(showsSavedFigures(parseShow('duplicates'))).toBe(false)
  })

  it('one kind of document shows only that kind', () => {
    expect(shown('kind:ELECTRICITY_BILL')).toEqual(['d1', 'd2'])
  })

  it('saved figures with a problem shows no documents', () => {
    expect(shown('saved')).toEqual([])
    expect(showsSavedFigures(parseShow('saved'))).toBe(true)
  })

  it('reads anything it does not know as everything', () => {
    expect(parseShow(undefined)).toBe('all')
    expect(parseShow('<script>')).toBe('all')
    expect(parseShow('kind:not a kind')).toBe('all')
  })
})
