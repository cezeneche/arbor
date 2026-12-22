#!/usr/bin/env node
// Refocus 1.5, step 2: check the answer sheets and build the scorer's answers.
//
//   node eval/real_set/answers.mjs ~/arbor-real-set
//
// Reads answers-labeller-1.csv (and -2, once a second person has filled it).
// Names every problem in plain words and stops if there is one. Compares the
// two sheets field by field: the set is done (1.5) when they agree on at least
// 98% of fields and every difference is settled. Writes, inside the folder:
//   expected/cases.json    the answers, from sheet 1, in the scorer's shape
//   differences.csv        where the two sheets disagree, to settle together
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { casesFromAnswers, compareAnswers, expectedFile, toCsv } from './real-set.ts'

const dirArg = process.argv[2]
if (!dirArg) {
  console.error('Usage: node eval/real_set/answers.mjs <folder>')
  process.exit(2)
}
const dir = path.resolve(dirArg.replace(/^~(?=$|\/)/, process.env.HOME ?? '~'))
const registerFile = path.join(dir, 'register.json')
if (!existsSync(registerFile)) {
  console.error(`No register in ${dir}: run eval/real_set/setup.mjs first.`)
  process.exit(2)
}
const { company, documents } = JSON.parse(readFileSync(registerFile, 'utf8'))
const sheet = n => {
  const f = path.join(dir, `answers-labeller-${n}.csv`)
  return existsSync(f) ? readFileSync(f, 'utf8') : null
}

const first = sheet(1)
const { cases, problems } = casesFromAnswers(first ?? '', documents)
const blocking = problems.filter(p => !p.endsWith('has no answers yet'))
const unanswered = problems.filter(p => p.endsWith('has no answers yet'))
if (blocking.length) {
  console.error(`answers-labeller-1.csv has ${blocking.length} problem(s) to fix:`)
  for (const p of blocking) console.error(`  - ${p}`)
  process.exit(1)
}
mkdirSync(path.join(dir, 'expected'), { recursive: true })
writeFileSync(
  path.join(dir, 'expected', 'cases.json'),
  JSON.stringify(expectedFile(company, cases), null, 1) + '\n',
)
console.log(`${cases.length} of ${documents.length} document(s) answered; written to expected/cases.json.`)
for (const p of unanswered) console.log(`  - ${p}`)

const second = sheet(2)
const secondProblems = second ? casesFromAnswers(second, documents).problems : []
if (!second || secondProblems.filter(p => p.endsWith('has no answers yet')).length === documents.length) {
  console.log(
    'Only one person has labelled so far. The set is done (1.5) once a second person has labelled every document and the two agree.',
  )
  process.exit(0)
}
const r = compareAnswers(first, second, documents)
writeFileSync(
  path.join(dir, 'differences.csv'),
  toCsv([
    ['document', 'field', 'labeller 1', 'labeller 2'],
    ...r.differences.map(d => [d.id, d.field, d.first, d.second]),
  ]),
)
const pct = (100 * r.share).toFixed(1)
console.log(`The two labellers agree on ${r.agreed} of ${r.fields} fields (${pct}%).`)
if (r.differences.length === 0 && r.share >= 0.98 && unanswered.length === 0)
  console.log('Every field agrees: the set is done (1.5).')
else
  console.log(
    `${r.differences.length} difference(s) to settle, listed in differences.csv. Settle each one by correcting both sheets, then run this again.`,
  )
