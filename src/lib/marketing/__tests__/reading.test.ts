import { readingCopy } from '../reading'

// The site must be true of the product as it is running.
// Refocus 4D.9 and rule 13: photos and scans are read now, but not yet
// promised (no real faded photo has been tested, O2). So the site neither
// says they cannot be read nor claims they are.
it('claims no AI, and says nothing about photos or scans either way, while AI is off', () => {
  const off = Object.values(readingCopy(false)).join(' ')
  expect(off).not.toMatch(/(?<!No )AI reads/)
  expect(off).not.toMatch(/photo|scan|picture/i)
  expect(readingCopy(false).upload).toMatch(/reads a PDF that carries its own text/)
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
