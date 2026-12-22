#!/usr/bin/env node
// Refocus 1.5, step 1: register the documents in a real-document folder.
//
//   node eval/real_set/setup.mjs ~/arbor-real-set [--company "Your Company Ltd"]
//
// Put the documents in <folder>/documents/ first. Run it again whenever you add
// documents: earlier numbers, halves and typed answers never change. It writes,
// all inside the folder and never in the repository:
//   inputs/<id>_<name>          a copy of each document, as the scorer reads it
//   register.json               each document's number, kind, size, fingerprint and half
//   consent.md                  who gave the documents, how long they are kept, who may open them
//   answers-labeller-1.csv      the answer sheet for the first person (and -2 for the second)
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { answersTemplate, formatOf, register } from './real-set.ts'
import { classifyFile, isAdmitted } from '../../src/lib/upload/file-kinds.ts'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const dirArg = args.find(a => !a.startsWith('--'))
const companyAt = args.indexOf('--company')
if (!dirArg) {
  console.error('Usage: node eval/real_set/setup.mjs <folder> [--company "Your Company Ltd"]')
  process.exit(2)
}
const dir = path.resolve(dirArg.replace(/^~(?=$|\/)/, process.env.HOME ?? '~'))
if (dir === REPO || dir.startsWith(REPO + path.sep)) {
  console.error(
    `${dir} is inside the repository. Real documents must stay outside it; choose a folder such as ~/arbor-real-set.`,
  )
  process.exit(2)
}

const docsDir = path.join(dir, 'documents')
if (!existsSync(docsDir)) {
  mkdirSync(docsDir, { recursive: true })
  console.log(`Made ${docsDir}. Put your documents in it, then run this again.`)
  process.exit(0)
}

const registerFile = path.join(dir, 'register.json')
const before = existsSync(registerFile)
  ? JSON.parse(readFileSync(registerFile, 'utf8'))
  : { company: null, documents: [] }
const company = companyAt >= 0 ? args[companyAt + 1] : before.company
if (!company) {
  console.error(
    'Say whose documents these are, once: --company "Your Company Ltd" (the name as it is printed on your bills).',
  )
  process.exit(2)
}

const files = readdirSync(docsDir)
  .filter(name => !name.startsWith('.') && statSync(path.join(docsDir, name)).isFile())
  .sort()
  .map(name => {
    const bytes = readFileSync(path.join(docsDir, name))
    const seen = { name, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }
    const kind = classifyFile(new Uint8Array(bytes))
    if ('refused' in kind) return { ...seen, refused: kind.refused }
    if (!isAdmitted(kind.kind)) return { ...seen, refused: `Arbor does not read ${kind.kind} files yet` }
    return { ...seen, kind: kind.kind }
  })

const { documents, added, repeats, refused } = register(before.documents, files)
mkdirSync(path.join(dir, 'inputs'), { recursive: true })
for (const d of documents) {
  const copy = path.join(dir, 'inputs', `${d.id}_${d.name}`)
  if (!existsSync(copy) && existsSync(path.join(docsDir, d.name)))
    copyFileSync(path.join(docsDir, d.name), copy)
}
writeFileSync(registerFile, JSON.stringify({ company, documents, refused }, null, 2) + '\n')

const consent = path.join(dir, 'consent.md')
if (!existsSync(consent)) {
  writeFileSync(
    consent,
    `# Consent for the real-document set (refocus 1.5)

Fill in one block for each company whose documents are in this folder.

## ${company}

- Who gave the documents, and when:
- Written consent kept at (file or email):
- How long the documents may be kept (then deleted from this folder and its results):
- Who may open them:
- Anything to leave out or blur:
`,
  )
}
for (const n of [1, 2]) {
  const sheet = path.join(dir, `answers-labeller-${n}.csv`)
  writeFileSync(
    sheet,
    answersTemplate(documents, existsSync(sheet) ? readFileSync(sheet, 'utf8') : undefined),
  )
}

const half = h => documents.filter(d => d.heldBack === h).length
console.log(`${documents.length} document(s) registered for ${company}; ${added.length} new.`)
for (const d of documents.filter(d => added.includes(d.id)))
  console.log(`  ${d.id}  ${d.name}  (${formatOf(d.kind)}${d.heldBack ? ', held back' : ''})`)
for (const r of repeats)
  console.log(`  ${r.name} is the same file as document ${r.sameAs}; not counted twice.`)
for (const r of refused) console.log(`  ${r.name} was not registered: ${r.reason}.`)
console.log(`Held back: ${half(true)}. Open to look at: ${half(false)}.`)
console.log(`Next: fill in ${path.join(dir, 'consent.md')} and ${path.join(dir, 'answers-labeller-1.csv')}.`)
