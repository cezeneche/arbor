import { parseDocumentDate } from '../date'

// Date.parse reads "01/03/2026" as 3 January, and returns nothing for
// "31/03/2026", "14.02.2026" or "1st March 2026" — the forms UK and European
// documents print. A bill was then filed under the wrong months, or the last 365
// days, and nothing said so.
describe('parseDocumentDate', () => {
  it.each([
    ['2026-03-01', '2026-03-01'],
    ['2026-03-01T00:00:00.000Z', '2026-03-01'],
    ['01/03/2026', '2026-03-01'],
    ['31/03/2026', '2026-03-31'],
    ['05/04/2026 07:12', '2026-04-05'],
    ['16/3/26', '2026-03-16'],
    ['14.02.2026', '2026-02-14'],
    ['14-02-2026', '2026-02-14'],
    ['14-Feb-26', '2026-02-14'],
    ['22 Mar 26', '2026-03-22'],
    ['1 March 2026', '2026-03-01'],
    ['1st March 2026', '2026-03-01'],
    ['7th April 2026', '2026-04-07'],
    ['Mon 16/3/26', '2026-03-16'],
    ['Thu, 09 Apr 2026', '2026-04-09'],
    ['March 12, 2026', '2026-03-12'],
    ['14. Februar 2026', '2026-02-14'],
    ['3 März 2026', '2026-03-03'],
    ['20260319', '2026-03-19'],
    // Month first, and only because day first is not a date.
    ['03/29/2026', '2026-03-29'],
  ])('%s is %s', (raw, iso) => {
    expect(parseDocumentDate(raw)?.toISOString().slice(0, 10)).toBe(iso)
  })

  it.each([
    [null],
    [undefined],
    [''],
    ['  '],
    ['not a date'],
    ['32/13/2026'],
    ['30/02/2026'],
    ['March'],
    ['2026'],
    ['Q1 2026'],
    ['48,250'],
  ])('%s is not a date', raw => {
    expect(parseDocumentDate(raw)).toBeNull()
  })

  it('is the day itself, whatever timezone the server is in', () => {
    expect(parseDocumentDate('01/03/2026')?.toISOString()).toBe('2026-03-01T00:00:00.000Z')
  })
})
