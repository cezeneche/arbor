// What Arbor accepts at upload, how it reads each kind, what each has been
// tested on, and what it promises (refocus 4B.13; rule 13). One place, so the
// upload page, the public site and the PRD cannot drift apart.
//
// Rule 13: a format is "supported" only when it passes tests on real samples.
// Until the owner's real documents arrive (O2), every format added in Phase 4B
// is accepted and read, but not promised on the public site. PDF was promised
// before the rule; Phase 5.1 confirms it on real files with the rest.
import type { FileKind } from '@/lib/upload/file-kinds'

export type TestedOn = 'the free test set' | 'samples written to its standard' | 'real files'

export interface FormatEntry {
  kinds: FileKind[]
  /** As a person names it. */
  name: string
  howRead: string
  testedOn: TestedOn
  /** Named on the public site as something Arbor reads. */
  claimed: boolean
}

export const FORMATS: FormatEntry[] = [
  {
    kinds: ['pdf'],
    name: 'PDF',
    howRead: 'Its own text, by the labels printed beside each figure.',
    testedOn: 'the free test set',
    claimed: true,
  },
  {
    kinds: ['jpeg', 'png', 'heic', 'tiff'],
    name: 'photo or scan (JPEG, PNG, HEIC, TIFF)',
    howRead:
      'By OCR on our own servers, cleaned up when that helps; every figure is shown to check against the picture.',
    testedOn: 'the free test set',
    claimed: false,
  },
  {
    kinds: ['xlsx', 'xls', 'ods', 'csv'],
    name: 'spreadsheet (Excel, OpenDocument, CSV)',
    howRead: 'Cell by cell; the person confirms the columns and checks the rows.',
    testedOn: 'the free test set',
    claimed: false,
  },
  {
    kinds: ['xml', 'json'],
    name: 'XML or JSON export',
    howRead: 'Safely, as rows: each record a row, each value with its path.',
    testedOn: 'samples written to its standard',
    claimed: false,
  },
  {
    kinds: ['edi', 'dbf'],
    name: 'EDI or dBase export',
    howRead: 'Segment by segment, or record by record, as rows.',
    testedOn: 'samples written to its standard',
    claimed: false,
  },
  {
    kinds: ['docx'],
    name: 'Word document',
    howRead: 'Its text and tables, by the same labels as a PDF.',
    testedOn: 'samples written to its standard',
    claimed: false,
  },
  {
    kinds: ['txt'],
    name: 'text file',
    howRead: 'Its lines, by the same labels as a PDF; a fixed-width table as rows.',
    testedOn: 'the free test set',
    claimed: false,
  },
  {
    kinds: ['eml'],
    name: 'saved email',
    howRead: 'Its subject, sender, date and body; an attachment is uploaded on its own.',
    testedOn: 'the free test set',
    claimed: false,
  },
]

/** The upload page's line: every kind Arbor accepts, in plain words. */
export function acceptedFormatsLine(): string {
  const names = FORMATS.map(f => f.name)
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
}
