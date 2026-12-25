/**
 * Copy rules for the signed-in product, checked over the source.
 *
 * 1. Supplier screens speak plain English (CLAUDE.md, PRD §7): no tier codes, no
 *    "confidence threshold", no "records are written". The labels a supplier
 *    sees are Verified, Declared and Estimated.
 * 2. A dash between words is a dash, not a spaced hyphen ("up to date - nothing
 *    needs checking" read as unfinished).
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const root = join(__dirname, '..', '..', '..')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (name === '__tests__' || name === 'node_modules') return []
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) ? [p] : []
  })
}

/** Lines that can show text: comments dropped, arithmetic left alone. */
function textLines(file: string): { n: number; line: string }[] {
  // Blank out block comments (JSX ones included), keeping line numbers.
  const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '))
  return source
    .split('\n')
    .map((line, i) => ({ n: i + 1, line }))
    .filter(({ line }) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line))
}

const SUPPLIER_SCREENS = [
  'src/app/(portal)/upload/page.tsx',
  'src/app/(portal)/upload/[id]/review/page.tsx',
  'src/app/(portal)/review/page.tsx',
  'src/app/(portal)/uploads',
  'src/app/(portal)/dashboard',
  'src/app/(portal)/onboarding',
  'src/app/(portal)/inbound-requests',
  'src/app/(portal)/shares/page.tsx',
  'src/app/(portal)/settings/integrations/page.tsx',
  'src/app/(portal)/settings/api-keys/page.tsx',
  'src/app/supplier',
  'src/app/submit',
  // The new workspace (refocus 4H.7): its screens and what they are built from.
  'src/app/(portal)/overview',
  // Overview, Documents and the Records search (refocus 4H.10).
  'src/components/ReviewFilter.tsx',
  'src/components/UploadNotes.tsx',
  'src/components/RecordsSearch.tsx',
  'src/lib/review/review-filter.ts',
  'src/lib/workspace/overview.ts',
  'src/app/(portal)/export/page.tsx',
  'src/app/(portal)/upload/[id]/source',
  'src/components/InboxList.tsx',
  'src/components/HomeTasks.tsx',
  'src/components/WaitingList.tsx',
  'src/components/ExportHub.tsx',
  'src/components/SourceView.tsx',
  'src/components/SeveralDocuments.tsx',
  'src/components/ReadAgain.tsx',
  'src/components/TypeQuestion.tsx',
  'src/components/EmailNotices.tsx',
  'src/components/ExtractionReview.tsx',
]

const JARGON = [
  /\bTier [ABC]\b/,
  /confidence threshold/i,
  /records are written/i,
  /certify its data/i,
  /trust tiers?\b/i,
]

test('supplier screens use plain English', () => {
  const found: string[] = []
  for (const entry of SUPPLIER_SCREENS) {
    const p = join(root, entry)
    const files = statSync(p).isDirectory() ? walk(p) : [p]
    for (const f of files)
      for (const { n, line } of textLines(f))
        for (const re of JARGON)
          if (re.test(line)) found.push(`${f.slice(root.length + 1)}:${n} ${line.trim()}`)
  }
  expect(found).toEqual([])
})

test('no spaced hyphen stands in for a dash in signed-in screens', () => {
  const dirs = [
    'src/app/(portal)',
    'src/app/(auth)',
    'src/app/submit',
    'src/app/supplier',
    'src/app/share',
    'src/components',
  ]
  const found: string[] = []
  for (const d of dirs)
    for (const f of walk(join(root, d))) {
      if (f.includes(`${join('components', 'marketing')}`)) continue
      for (const { n, line } of textLines(f)) {
        // A word, a spaced hyphen, a word — but not `a - b` arithmetic on identifiers.
        if (
          /[A-Za-z,'] - [A-Za-z]/.test(line) &&
          !/[\w)\]] - [\w(]+[\s;,)]*$|=\s|\(\w+ - \w+\)|Math\./.test(line)
        )
          found.push(`${f.slice(root.length + 1)}:${n} ${line.trim()}`)
      }
    }
  expect(found).toEqual([])
})
