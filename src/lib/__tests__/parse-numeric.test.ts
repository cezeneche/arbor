import { couldBeRead, parseNumericValue } from '@/lib/parse-numeric'

// Data-integrity guard. Extracted/entered values arrive as strings in whatever
// form the document printed. parseFloat stopped at the first comma or space
// ("48,250" -> 48, "12 480" -> 12), which silently corrupted stored quantities
// by up to 1000×. A string that is not one number is null, so a person is asked.

describe('parseNumericValue', () => {
  it.each([
    // The bug that stored 48,250 kWh as 48.
    ['48,250', 48250],
    ['1,234,567', 1234567],
    ['1,234.56', 1234.56],
    ['24500', 24500],
    ['3.14', 3.14],
    ['24500 kg', 24500],
    ['48,250 kWh', 48250],
    ['  100  ', 100],
    ['24.500,00', 24500],
    ['24500,5', 24500.5],
    ['1,5', 1.5],
    ['12 480', 12480],
    ['1 234,5', 1234.5],
    ['12 480', 12480],
    ['12 200.000', 12200],
    ['12200.000', 12200],
    ["12'480", 12480],
    ['£1,200.50', 1200.5],
    ['€ 18.375,00', 18375],
    ['GBP 10,614', 10614],
    ['(500)', -500],
    ['-48,250', -48250],
    ['+12', 12],
    ['3.2e3', 3200],
    ['0.412', 0.412],
    ['1.234.567', 1234567],
    ['23.5%', 23.5],
  ])('%s is %s', (raw, want) => {
    expect(parseNumericValue(raw)).toBe(want)
  })

  it.each([
    [''],
    ['   '],
    [null],
    [undefined],
    ['n/a'],
    ['approx 500'],
    ['12 x 40'],
    ['5 of 10'],
    ['1,23,4'],
    ['½'],
    ['2026-03-01'],
  ])('%s is not one number', raw => {
    expect(parseNumericValue(raw)).toBeNull()
  })

  it('reads a lone dot as the decimal point and a lone comma as thousands, as the UK writes them', () => {
    expect(parseNumericValue('24.500')).toBe(24.5)
    expect(parseNumericValue('24,500')).toBe(24500)
  })

  it('reads them the other way round when the document does', () => {
    expect(parseNumericValue('24.500', { decimal: ',' })).toBe(24500)
    expect(parseNumericValue('24,500', { decimal: ',' })).toBe(24.5)
  })
})

describe('couldBeRead', () => {
  it('names both readings of a number the page does not settle', () => {
    expect(couldBeRead('24.500')).toEqual([24.5, 24500])
    expect(couldBeRead('24,500', { foreign: true })).toEqual([24.5, 24500])
  })
  it('is null when only one reading is possible', () => {
    for (const raw of ['24,500', '12200.000', '12 200.000', '0.412', '1,234.56', '24.5'])
      expect(couldBeRead(raw)).toBeNull()
  })
})
