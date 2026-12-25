// What arbor accepts at upload and how it reads each kind (refocus 4B.13), and
// what it has shown it reads (refocus 5.1). The upload page, the public site and
// the PRD all take the list from here, so they cannot drift apart.
//
// Nothing about support is written by hand. src/lib/formats.proven.json is
// generated from the proofs (eval/arbor_messy/proofs.audit.ts, by
// scripts/formats/prove.mjs) and CI fails while it is stale: a kind whose proof
// is removed or fails drops off the list.
//
// Rule 13: a format is promised publicly only when every kind in it is proven
// on real files. Until the owner's real documents arrive (O2), only PDF is
// promised, as it was before the rule.
import type { FileKind } from '@/lib/upload/file-kinds'
import provenFile from './formats.proven.json'

export type TestedOn = 'the free test set' | 'samples written to its standard' | 'real files'

export interface Proven {
  [kind: string]: { testedOn: string[]; proofs: string[] }
}

interface FormatDefinition {
  /** Each kind, as a person names it. */
  kinds: Partial<Record<FileKind, string>>
  /** The format, as a person names it, from its proven kinds' names. */
  name: (labels: string[]) => string
  howRead: string
  /** Promised before rule 13 (PDF only), until real files prove it (5.1, O2). */
  claimedBeforeTheRule?: true
}

export interface FormatEntry {
  /** The kinds proven to be read. */
  kinds: FileKind[]
  /** As a person names it, with the kinds proven. */
  name: string
  howRead: string
  /** The weakest evidence across its proven kinds. */
  testedOn: TestedOn
  /** Named on the public site as something arbor reads. */
  claimed: boolean
}

const DEFINITIONS: FormatDefinition[] = [
  {
    kinds: { pdf: 'PDF' },
    name: () => 'PDF',
    howRead: 'Its own text, by the labels printed beside each figure.',
    claimedBeforeTheRule: true,
  },
  {
    kinds: { jpeg: 'JPEG', png: 'PNG', heic: 'HEIC', tiff: 'TIFF' },
    name: l => `photo or scan (${l.join(', ')})`,
    howRead:
      'By OCR on our own servers, cleaned up when that helps; every figure is shown to check against the picture.',
  },
  {
    kinds: { xlsx: 'Excel', xls: 'Excel', ods: 'OpenDocument', csv: 'CSV' },
    name: l => `spreadsheet (${l.join(', ')})`,
    howRead: 'Cell by cell; the person confirms the columns and checks the rows.',
  },
  {
    kinds: { xml: 'XML', json: 'JSON' },
    name: l => `${l.join(' or ')} export`,
    howRead: 'Safely, as rows: each record a row, each value with its path.',
  },
  {
    kinds: { edi: 'EDI', dbf: 'dBase' },
    name: l => `${l.join(' or ')} export`,
    howRead: 'Segment by segment, or record by record, as rows.',
  },
  {
    kinds: { docx: 'Word' },
    name: () => 'Word document',
    howRead: 'Its text and tables, by the same labels as a PDF.',
  },
  {
    kinds: { txt: 'text' },
    name: () => 'text file',
    howRead: 'Its lines, by the same labels as a PDF; a fixed-width table as rows.',
  },
  {
    kinds: { eml: 'email' },
    name: () => 'saved email',
    howRead: 'Its subject, sender, date and body; an attachment is uploaded on its own.',
  },
]

const RANK: TestedOn[] = ['the free test set', 'samples written to its standard', 'real files']
const weakest = (list: string[]): TestedOn =>
  (RANK.find(r => list.includes(r)) ?? 'the free test set') as TestedOn

/** The formats as the proofs show them. Pure, so a missing proof can be tested. */
export function formatsFrom(proven: Proven): FormatEntry[] {
  return DEFINITIONS.flatMap(d => {
    const kinds = (Object.keys(d.kinds) as FileKind[]).filter(k => proven[k])
    if (kinds.length === 0) return []
    const labels = [...new Set(kinds.map(k => d.kinds[k]!))]
    const name = d.name(labels)
    // For a multi-kind format, the evidence is its weakest kind's best.
    const best = kinds.map(k => RANK[Math.max(...proven[k].testedOn.map(t => RANK.indexOf(t as TestedOn)))])
    const testedOn = weakest(best)
    const allReal = kinds.length === Object.keys(d.kinds).length && testedOn === 'real files'
    return [
      { kinds, name, howRead: d.howRead, testedOn, claimed: allReal || Boolean(d.claimedBeforeTheRule) },
    ]
  })
}

export const FORMATS: FormatEntry[] = formatsFrom((provenFile as { kinds: Proven }).kinds)

/** The upload page's line: every kind arbor has shown it reads, in plain words. */
export function acceptedFormatsLine(formats: FormatEntry[] = FORMATS): string {
  const names = formats.map(f => f.name)
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
}
