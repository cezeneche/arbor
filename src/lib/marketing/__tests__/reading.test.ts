import { readingCopy } from '../reading'

// The site must be true of the product as it is running.
it('claims no AI, and no reading of photos, while AI is off', () => {
  const off = Object.values(readingCopy(false)).join(' ')
  expect(off).not.toMatch(/(?<!No )AI reads/)
  expect(off).toMatch(/photo or a scan you type in/)
  expect(readingCopy(false).upload).toMatch(/need the PDF/)
})

it('keeps the words for when AI is on', () => {
  expect(readingCopy(true).method).toMatch(/AI reads the documents/)
})

it('follows the switch', () => {
  delete process.env.AI_CALLS
  expect(readingCopy()).toBe(readingCopy(false))
  process.env.AI_CALLS = 'on'
  expect(readingCopy()).toBe(readingCopy(true))
  delete process.env.AI_CALLS
})
