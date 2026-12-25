#!/usr/bin/env node
// Refocus 1.6: the starting point on real documents, in plain words, from one
// measured run (run by measure.sh).
//
//   node eval/real_set/baseline.mjs <run.json> <summary.json>
import { readFileSync } from 'node:fs'
import { baseline } from './real-set.ts'

const [runFile, summaryFile] = process.argv.slice(2)
if (!runFile || !summaryFile) {
  console.error('Usage: node eval/real_set/baseline.mjs <run.json> <summary.json>')
  process.exit(2)
}
const b = baseline(JSON.parse(readFileSync(runFile, 'utf8')), JSON.parse(readFileSync(summaryFile, 'utf8')))
const time = s => (s < 1 ? `${Math.round(s * 1000)} ms` : `${s.toFixed(1)} s`)
const pct = (a, n) => (n ? `${Math.round((100 * a) / n)}%` : 'n/a')
console.log(`## Starting point (refocus 1.6)

| What | Result |
|---|---|
| Documents read | ${b.documents} |
| Values that reach a usable record | ${b.reachRecord.stored} of ${b.reachRecord.expected} (${pct(b.reachRecord.stored, b.reachRecord.expected)}) |
| Documents right after one unedited Save | ${b.rightAfterOneSave.right} of ${b.rightAfterOneSave.of} |
| Corrections per document (values to type in or fix) | ${b.correctionsPerDocument.toFixed(1)} |
| arbor's reading time per document | median ${time(b.readingSeconds.median)}, slowest ${time(b.readingSeconds.slowest)} |
| Documents refused | ${b.refused.length}${b.refused.length ? ` (${b.refused.join(', ')})` : ''} |
| Values marked unreadable | ${b.unreadable} |

A person's checking time per document is timed in the 4H.9 sessions; it is not measured here.`)
