// Refocus 4H.2: Review is everything waiting for a person. A document waiting
// with no figures to check (a sheet to match, a certificate, a file that could
// not be read, a repeated file) used to be left off it.
import { whyWaiting } from '../waiting'

const doc = (o: Partial<Parameters<typeof whyWaiting>[0]> = {}): Parameters<typeof whyWaiting>[0] => ({
  fileType: 'application/pdf',
  repeatOf: null,
  job: { status: 'COMPLETE', rawOutput: {} },
  hasFiguresToCheck: false,
  ...o,
})

it('a spreadsheet waits for its columns to be matched', () => {
  expect(
    whyWaiting(doc({ fileType: 'text/csv', job: { status: 'COMPLETE', rawOutput: { sheets: [] } } })),
  ).toEqual(['Columns to match'])
})

it('a file that could not be read waits for its figures to be typed in', () => {
  expect(whyWaiting(doc({ job: { status: 'FAILED', rawOutput: null } }))).toEqual([
    'Could not be read: type it in',
  ])
  expect(whyWaiting(doc({ job: null }))).toEqual(['Could not be read: type it in'])
})

it('each question a person must answer is named', () => {
  expect(
    whyWaiting(
      doc({
        repeatOf: 'd0',
        job: {
          status: 'COMPLETE',
          rawOutput: {
            severalDocuments: { count: 2, parts: [] },
            typeCheck: { question: 'Is this an electricity bill?' },
          },
        },
      }),
    ),
  ).toEqual([
    'Same file as an earlier one',
    'May hold several documents',
    'Is it the kind you chose?',
    'Facts to check',
  ])
})

it('an answered several-documents question no longer waits', () => {
  expect(
    whyWaiting(
      doc({
        job: {
          status: 'COMPLETE',
          rawOutput: { severalDocuments: { count: 2, parts: [], oneDocument: { by: 'u', at: 'x' } } },
        },
      }),
    ),
  ).toEqual(['Facts to check'])
})

it('a document with figures to check says so first', () => {
  expect(whyWaiting(doc({ hasFiguresToCheck: true }))).toEqual(['Figures to check'])
})
