// Refocus 4B.13: the site claims exactly the formats the tests show (rule 13).
import { FORMATS, acceptedFormatsLine, formatsFrom, type Proven } from '../formats'
import provenFile from '../formats.proven.json'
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

it('lists every kind the upload accepts, each proven by a passing test (5.1)', () => {
  const listed = FORMATS.flatMap(f => f.kinds)
  expect([...listed].sort()).toEqual(ALL.filter(isAdmitted).sort())
})

it('promises a format only once all its kinds passed on real files, or if it was promised before the rule (PDF)', () => {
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

// Refocus 5.1: the list is the proofs. Removing a format's passing proof
// removes it from the list.
describe('the list follows the proofs', () => {
  const proven = (provenFile as { kinds: Proven }).kinds
  const without = (...kinds: string[]) =>
    Object.fromEntries(Object.entries(proven).filter(([k]) => !kinds.includes(k))) as Proven

  it('a format whose proof is gone leaves the list', () => {
    expect(acceptedFormatsLine(formatsFrom(without('pdf')))).not.toContain('PDF')
    expect(acceptedFormatsLine(formatsFrom(without('docx')))).not.toContain('Word')
  })

  it('a kind whose proof is gone leaves its format’s name', () => {
    expect(acceptedFormatsLine(formatsFrom(without('heic')))).toContain('photo or scan (JPEG, PNG, TIFF)')
    expect(acceptedFormatsLine(formatsFrom(without('json')))).toContain('XML export')
  })

  it('a format is promised once every kind in it is proven on real files', () => {
    const real = Object.fromEntries(
      Object.entries(proven).map(([k, v]) => [k, { ...v, testedOn: [...v.testedOn, 'real files'] }]),
    ) as Proven
    expect(formatsFrom(real).every(f => f.claimed)).toBe(true)
    const partly = { ...real, heic: proven.heic }
    expect(formatsFrom(partly).find(f => f.name.startsWith('photo'))?.claimed).toBe(false)
  })
})
