// Refocus 4B.13: the site claims exactly the formats the tests show (rule 13).
import { FORMATS, acceptedFormatsLine } from '../formats'
import { isAdmitted, type FileKind } from '../upload/file-kinds'
import { readingCopy } from '../marketing/reading'

const ALL: FileKind[] = [
  'pdf',
  'jpeg',
  'png',
  'heic',
  'tiff',
  'xlsx',
  'xls',
  'ods',
  'csv',
  'xml',
  'json',
  'docx',
  'txt',
  'eml',
  'edi',
  'dbf',
]

it('lists every kind the upload accepts, and only those', () => {
  const listed = FORMATS.flatMap(f => f.kinds)
  expect([...listed].sort()).toEqual(ALL.filter(isAdmitted).sort())
})

it('promises a format only once it passed on real files, or if it was promised before the rule (PDF)', () => {
  const claimed = FORMATS.filter(f => f.claimed)
  expect(claimed.filter(f => f.testedOn !== 'real files' && f.name !== 'PDF')).toEqual([])
})

// The words a person would read as a promise to read their file.
const UNCLAIMED_WORDS: Record<string, RegExp> = {
  'photo or scan (JPEG, PNG, HEIC, TIFF)': /\b(photos?|jpe?g|png|scans?)\b(?![^.]*type (in|them))/i,
  'spreadsheet (Excel, OpenDocument, CSV)': /\b(spreadsheets?|excel|xlsx?|csv|opendocument)\b/i,
  'XML or JSON export': /\b(xml|json)\b/i,
  'EDI or dBase export': /\b(edi|dbase|dbf)\b/i,
  'Word document': /\b(word documents?|docx)\b/i,
  'text file': /\btext files?\b/i,
  'saved email': /\b(saved )?e-?mails?\b/i,
}

it.each([true, false])('the public reading copy (AI %s) promises no format that is not claimed', ai => {
  const copy = Object.values(readingCopy(ai)).join(' ')
  const promised = FORMATS.filter(f => !f.claimed && UNCLAIMED_WORDS[f.name]?.test(copy)).map(f => f.name)
  expect(promised).toEqual([])
})

it('names every accepted kind on the upload page', () => {
  expect(acceptedFormatsLine()).toBe(
    'PDF, photo or scan (JPEG, PNG, HEIC, TIFF), spreadsheet (Excel, OpenDocument, CSV), XML or JSON export, EDI or dBase export, Word document, text file or saved email',
  )
})
