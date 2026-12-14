#!/usr/bin/env node
// CI's floor for the free messy-data test set (refocus to-do 1.4).
//
//   node scripts/ci/messy-floor.mjs <summary.json> [floor.json]
//
// The summary comes from eval/arbor_messy/score.py with SUMMARY_OUT set, after
// `eval/arbor_messy/run.sh --no-ai`, which calls no model and costs nothing.
// The floor is eval/arbor_messy/floor.json. It only rises.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`

/** Pure: every way a run falls below the floor, in plain words. Empty when it does not. */
export function floorFailures(summary, floor) {
  const failures = []
  if (summary.goodCases < floor.goodCases) {
    failures.push(
      `Only ${summary.goodCases} of ${floor.goodCases} good cases were scored; a case that did not run is a failure.`,
    )
  } else if (summary.oneSaveRight < floor.oneSaveRight) {
    failures.push(
      `Right after one unedited Save: ${summary.oneSaveRight} of ${summary.goodCases}, below the floor of ${floor.oneSaveRight}.`,
    )
  }
  const precision = summary.returned ? summary.readRight / summary.returned : 1
  if (precision < floor.readPrecision) {
    failures.push(
      `Returned values right: ${summary.readRight} of ${summary.returned} (${pct(summary.readRight, summary.returned)}), below the floor of ${floor.readPrecision * 100}%.`,
    )
  }
  // Added at Gate 4C: how many expected values reach structure.
  if (typeof floor.stored === 'number' && (summary.stored ?? 0) < floor.stored) {
    failures.push(
      `Stored values: ${summary.stored ?? 0} of the expected ones, below the floor of ${floor.stored}.`,
    )
  }
  if (summary.savedWithoutPerson > floor.savedWithoutPerson) {
    failures.push(
      `Saved with no person involved: ${summary.savedWithoutPerson} document(s); the floor allows ${floor.savedWithoutPerson}.`,
    )
  }
  // Added for refocus 4F.5: flags worth reading.
  if (typeof floor.flagsRealShare === 'number' && (summary.flagsJudged ?? 0) > 0) {
    const share = summary.flagsReal / summary.flagsJudged
    if (share < floor.flagsRealShare) {
      failures.push(
        `Flags worth reading: ${summary.flagsReal} of ${summary.flagsJudged} (${pct(summary.flagsReal, summary.flagsJudged)}) were real problems, below the floor of ${floor.flagsRealShare * 100}%.`,
      )
    }
  }
  if (
    typeof floor.wrongTenfoldUnflagged === 'number' &&
    (summary.wrongTenfoldUnflagged ?? 0) > floor.wrongTenfoldUnflagged
  ) {
    failures.push(
      `Values wrong by ten times or more with no flag: ${summary.wrongTenfoldUnflagged}; the floor allows ${floor.wrongTenfoldUnflagged}.`,
    )
  }
  return failures
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [summaryPath, floorPath = 'eval/arbor_messy/floor.json'] = process.argv.slice(2)
  if (!summaryPath) {
    console.error('Usage: node scripts/ci/messy-floor.mjs <summary.json> [floor.json]')
    process.exit(2)
  }
  const summary = JSON.parse(readFileSync(summaryPath, 'utf8'))
  const floor = JSON.parse(readFileSync(floorPath, 'utf8'))
  const failures = floorFailures(summary, floor)
  console.log(
    `Free test set: ${summary.oneSaveRight} of ${summary.goodCases} right after one Save; ` +
      `returned values right ${summary.readRight} of ${summary.returned}; ` +
      `saved with no person ${summary.savedWithoutPerson}; stored ${summary.stored} of ${summary.expected} expected values.`,
  )
  if (failures.length) {
    console.error('Below the floor in eval/arbor_messy/floor.json:')
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log('At or above the floor.')
}
