// Refocus 4D.5, 4D.7: no value from a picture is saved without a person seeing
// it beside its source. Every one is flagged to be checked against the
// picture, whatever the engine's confidence (it read a handwritten 14,320 as
// 14,220 at 88%); and a figure a picture can turn a thousand-fold, by reading a
// comma as a point, says both readings.
import { COULD_NOT_READ, markPictureFields, PICTURE_CHECK } from '../picture-fields'
import type { DocumentReading } from '../read-text'
import type { ExtractedFieldResult } from '../types'

const field = (o: Partial<ExtractedFieldResult>): ExtractedFieldResult => ({
  fieldName: 'quantity',
  rawValue: '61.42',
  rawUnit: 'L',
  sourceText: '61.42 L @ 143.9p',
  confidenceScore: 0.95,
  flagged: false,
  flagReason: null,
  ...o,
})

const photo: DocumentReading = {
  pages: [{ pageNumber: 1, lines: [] }],
  partlyRead: null,
  unreadable: null,
  picturePages: [1],
  pictureLines: { '61.42 L @ 143.9p': 0.88, 'Net kg 4.120': 0.91 },
}

it('flags every value read from a picture, at its line’s confidence', () => {
  const [f] = markPictureFields([field({})], photo)
  expect(f.flagged).toBe(true)
  expect(f.flagReason).toBe(PICTURE_CHECK)
  expect(f.confidenceScore).toBe(0.88)
})

it('flags a value from a photo even when its line cannot be matched', () => {
  const [f] = markPictureFields([field({ sourceText: 'something else' })], photo)
  expect(f.flagged).toBe(true)
})

it('says both readings of a figure a picture can turn a thousand-fold (4D.7)', () => {
  const [f] = markPictureFields(
    [field({ fieldName: 'lines[0].net_mass_kg', rawValue: '4.120', sourceText: 'Net kg 4.120' })],
    photo,
  )
  expect(f.flagReason).toBe(
    `This could be 4.12 or 4,120: a picture can turn a comma into a point. ${PICTURE_CHECK}`,
  )
})

it('leaves values from a page with its own text alone in a mixed PDF', () => {
  const mixed: DocumentReading = {
    ...photo,
    pages: [
      { pageNumber: 1, lines: [] },
      { pageNumber: 2, lines: [] },
    ],
    picturePages: [2],
  }
  const [f] = markPictureFields([field({ sourceText: 'Total 1,200 kWh' })], mixed)
  expect(f).toEqual(field({ sourceText: 'Total 1,200 kWh' }))
})

it('changes nothing for a document with no pictures', () => {
  const text: DocumentReading = { pages: [], partlyRead: null, unreadable: null }
  expect(markPictureFields([field({})], text)).toEqual([field({})])
})

it('keeps a reason already given', () => {
  const [f] = markPictureFields([field({ flagged: true, flagReason: 'Below nothing.' })], photo)
  expect(f.flagReason).toBe(`${PICTURE_CHECK} Below nothing.`)
})

// Refocus 4D.6: a value the engine could not recover is "could not be read",
// never filled in. On the free test set's handwritten log it read "3 410 kWh"
// as "2 410", sure of the "2" at only 59%.
it('leaves a value from a line it was barely sure of empty, to be typed in from the picture', () => {
  const unsure: DocumentReading = { ...photo, pictureLines: { 'Energy meter: | 2 410 kWh': 0.59 } }
  const [f] = markPictureFields(
    [
      field({
        fieldName: 'energy_consumption_total',
        rawValue: '2 410',
        sourceText: 'Energy meter: | 2 410 kWh',
      }),
    ],
    unsure,
  )
  expect(f).toMatchObject({
    rawValue: null,
    flagged: true,
    flagReason: COULD_NOT_READ,
    confidenceScore: 0.59,
  })
})
