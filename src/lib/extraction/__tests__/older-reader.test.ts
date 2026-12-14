// Refocus 4E.10: which readings were made by a reader Arbor has since improved.
import { readByOlderReader, LABEL_READER_VERSION } from '../extractor-version'

it('the current reader is not older', () => {
  expect(readByOlderReader(LABEL_READER_VERSION)).toBe(false)
  expect(readByOlderReader(`${LABEL_READER_VERSION}+arbor-goods-lines:v1`)).toBe(false)
})

it('a reading before pictures were read (4D) is older', () => {
  expect(readByOlderReader('labels+v1')).toBe(true)
  expect(readByOlderReader('labels+v1+arbor-goods-lines:v1')).toBe(true)
})

it('a reading with no stamp, made before stamping or cut short, is older', () => {
  expect(readByOlderReader(null)).toBe(true)
  expect(readByOlderReader(undefined)).toBe(true)
})

it('a reading by the AI reader is not called older by the rules', () => {
  expect(readByOlderReader('claude-sonnet-4-6+v1')).toBe(false)
})
