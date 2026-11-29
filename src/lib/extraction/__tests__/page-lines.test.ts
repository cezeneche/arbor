import { isReadable, lineText, toLines } from '../page-lines'

const item = (text: string, x: number, y: number, width = text.length * 5, height = 10) => ({
  text,
  x,
  y,
  width,
  height,
})
const read = (items: Parameters<typeof toLines>[0]) => toLines(items).map(lineText)

it('reads top to bottom and left to right, however the file ordered it', () => {
  expect(read([item('second', 50, 40), item('first', 50, 20)])).toEqual(['first', 'second'])
  expect(read([item('right', 200, 20), item('left', 50, 20)])).toEqual(['left | right'])
})

it('joins pieces of one phrase and separates columns', () => {
  expect(read([item('Total', 50, 20, 25), item('kWh', 78, 20, 15), item('48,250', 300, 20)])).toEqual([
    'Total kWh | 48,250',
  ])
  // Kerned letters touch: no space is invented.
  expect(read([item('48,', 50, 20, 15), item('250', 65, 20, 15)])).toEqual(['48,250'])
})

it('keeps a slightly raised figure on its own line of text', () => {
  expect(read([item('Net mass', 50, 20, 40), item('12.5', 200, 22)])).toEqual(['Net mass | 12.5'])
})

it('splits a row drawn as one string', () => {
  expect(read([item('Steel bar    2.400    tonnes', 50, 20)])).toEqual(['Steel bar | 2.400 | tonnes'])
})

it('does not call symbols text', () => {
  expect(isReadable(toLines([item('Electricity bill 48,250 kWh', 50, 20)]))).toBe(true)
  expect(isReadable(toLines([item('', 50, 20)]))).toBe(false)
  expect(isReadable([])).toBe(false)
})
