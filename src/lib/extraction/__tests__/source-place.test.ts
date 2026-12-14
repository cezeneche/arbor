// Refocus 4F.4: where on the original each value was read, so review can show
// it in place: a box on a page of a PDF, a line of a picture or a text file.
import { placeOf, placeByReadingAgain } from '../source-place'
import { toLines } from '../page-lines'
import type { DocumentReading } from '../read-text'

const item = (text: string, x: number, y: number, width = text.length * 5, height = 10) => ({
  text,
  x,
  y,
  width,
  height,
})

const pdf: DocumentReading = {
  pages: [
    { pageNumber: 1, width: 600, height: 800, lines: toLines([item('Severn Valley Energy', 50, 60)]) },
    {
      pageNumber: 2,
      width: 600,
      height: 800,
      lines: toLines([item('Total electricity used:', 50, 220), item('48,250 kWh', 200, 220)]),
    },
  ],
  partlyRead: null,
  unreadable: null,
}

it('a value on a PDF page is a box on that page, as parts of the page', () => {
  expect(placeOf(pdf, 'Total electricity used: 48,250 kWh')).toEqual({
    kind: 'box',
    page: 2,
    box: [50 / 600, 210 / 800, 250 / 600, 220 / 800],
  })
})

it('the cells of a table row are joined as the reader joins them', () => {
  const table: DocumentReading = {
    ...pdf,
    pages: [
      {
        pageNumber: 1,
        width: 600,
        height: 800,
        lines: toLines([item('Day', 50, 100), item('48,250 kWh', 300, 100)]),
      },
    ],
  }
  expect(placeOf(table, 'Day | 48,250 kWh')).toMatchObject({ kind: 'box', page: 1 })
})

it('a picture page, or a text file, is a line on its page', () => {
  const picture: DocumentReading = { ...pdf, picturePages: [2] }
  expect(placeOf(picture, 'Total electricity used: 48,250 kWh')).toEqual({ kind: 'line', page: 2, line: 1 })
  const text: DocumentReading = {
    pages: [
      {
        pageNumber: 1,
        lines: [
          [{ text: 'Subject: shipment', x: 0, right: 0 }],
          [{ text: 'Loaded 14.2 tonnes', x: 0, right: 0 }],
        ],
      },
    ],
    partlyRead: null,
    unreadable: null,
  }
  expect(placeOf(text, 'Loaded 14.2 tonnes')).toEqual({ kind: 'line', page: 1, line: 2 })
})

it('a value read over two lines covers both', () => {
  const two: DocumentReading = {
    ...pdf,
    pages: [
      {
        pageNumber: 1,
        width: 600,
        height: 800,
        lines: toLines([item('Supply address:', 50, 100), item('North Works', 50, 115)]),
      },
    ],
  }
  expect(placeOf(two, 'Supply address:\nNorth Works')).toEqual({
    kind: 'box',
    page: 1,
    box: [50 / 600, 90 / 800, 125 / 600, 115 / 800],
  })
})

it('text not found, or none, has no place: only the text is kept', () => {
  expect(placeOf(pdf, 'Not on the page')).toBeNull()
  expect(placeOf(pdf, '')).toBeNull()
  expect(placeOf(pdf, null)).toBeNull()
})

it('a value saved before places were kept is found by reading the text again', async () => {
  const text = Buffer.from('Subject: shipment 88402\n\nLoaded today: 14.2 tonnes of tube\n').toString(
    'base64',
  )
  expect(await placeByReadingAgain(text, 'text/plain', 'Loaded today: 14.2 tonnes of tube')).toMatchObject({
    kind: 'line',
    page: 1,
  })
  expect(await placeByReadingAgain(text, 'text/plain', 'Not in it')).toBeNull()
})
