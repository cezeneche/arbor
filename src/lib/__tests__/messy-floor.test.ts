import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Refocus to-do 1.4: the free messy-data test set runs on every pull request
// and fails it when arbor reads or saves worse than the floor. The floor only
// rises; each phase gate raises it to what that gate measured.

type Summary = {
  goodCases: number
  oneSaveRight: number
  returned: number
  readRight: number
  savedWithoutPerson: number
  stored?: number
  flagsJudged?: number
  flagsReal?: number
  wrongTenfoldUnflagged?: number
}

function check(summary: Summary, floor: unknown): string[] {
  const code = `import(${JSON.stringify(`${process.cwd()}/scripts/ci/messy-floor.mjs`)}).then(m =>
    process.stdout.write(JSON.stringify(m.floorFailures(...JSON.parse(process.argv[1])))))`
  return JSON.parse(
    execFileSync('node', ['--input-type=module', '-e', code, JSON.stringify([summary, floor])], {
      encoding: 'utf8',
    }),
  ) as string[]
}

const floor = { goodCases: 24, oneSaveRight: 12, readPrecision: 1, savedWithoutPerson: 0 }
const atFloor: Summary = {
  goodCases: 24,
  oneSaveRight: 12,
  returned: 240,
  readRight: 240,
  savedWithoutPerson: 0,
}

it('passes a run at the floor', () => {
  expect(check(atFloor, floor)).toEqual([])
})

it('passes a run above the floor', () => {
  expect(check({ ...atFloor, oneSaveRight: 15 }, floor)).toEqual([])
})

it('fails when fewer documents are right after one Save', () => {
  expect(check({ ...atFloor, oneSaveRight: 11 }, floor)).toEqual([
    'Right after one unedited Save: 11 of 24, below the floor of 12.',
  ])
})

it('fails when any returned value is wrong', () => {
  expect(check({ ...atFloor, readRight: 239 }, floor)).toEqual([
    'Returned values right: 239 of 240 (99.6%), below the floor of 100%.',
  ])
})

it('fails when anything was saved with no person involved', () => {
  expect(check({ ...atFloor, savedWithoutPerson: 1 }, floor)).toEqual([
    'Saved with no person involved: 1 document(s); the floor allows 0.',
  ])
})

it('fails when cases are missing from the run, rather than scoring fewer cases', () => {
  expect(check({ ...atFloor, goodCases: 20, oneSaveRight: 12 }, floor)).toEqual([
    'Only 20 of 24 good cases were scored; a case that did not run is a failure.',
  ])
})

// Gate 4C (14 December 2026): values that reach structure are part of the floor.
it('fails when fewer expected values are stored, once the floor names a number', () => {
  expect(check({ ...atFloor, stored: 146 }, { ...floor, stored: 147 })).toEqual([
    'Stored values: 146 of the expected ones, below the floor of 147.',
  ])
  expect(check({ ...atFloor, stored: 147 }, { ...floor, stored: 147 })).toEqual([])
})

it('reports every failure at once', () => {
  expect(check({ ...atFloor, oneSaveRight: 3, savedWithoutPerson: 2 }, floor)).toHaveLength(2)
})

it('scores the committed 7 December baseline as at the floor it set then', () => {
  const dir = mkdtempSync(join(tmpdir(), 'messy-floor-'))
  const summaryPath = join(dir, 'summary.json')
  execFileSync('python3', ['eval/arbor_messy/score.py', 'baseline-2026-12-07.json'], {
    env: { ...process.env, SCORES_OUT: join(dir, 'scores.md'), SUMMARY_OUT: summaryPath },
    encoding: 'utf8',
  })
  const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Summary
  expect(summary).toMatchObject(atFloor)
  expect(check(summary, floor)).toEqual([])
})

it('scores the committed Gate 4D run as exactly the current floor', () => {
  const dir = mkdtempSync(join(tmpdir(), 'messy-floor-'))
  const summaryPath = join(dir, 'summary.json')
  execFileSync('python3', ['eval/arbor_messy/score.py', 'gate-4e-2026-12-16.json'], {
    env: { ...process.env, SCORES_OUT: join(dir, 'scores.md'), SUMMARY_OUT: summaryPath },
    encoding: 'utf8',
  })
  const summary = JSON.parse(readFileSync(summaryPath, 'utf8')) as Summary
  const committedFloor = JSON.parse(readFileSync('eval/arbor_messy/floor.json', 'utf8'))
  expect(check(summary, committedFloor)).toEqual([])
  expect(summary.stored).toBe(committedFloor.stored)
  expect(summary.oneSaveRight).toBe(committedFloor.oneSaveRight)
})

it('leaves the paid-run scores file alone when given an output name', () => {
  const before = readFileSync('eval/arbor_messy/results/scores.md', 'utf8')
  const dir = mkdtempSync(join(tmpdir(), 'messy-floor-'))
  execFileSync('python3', ['eval/arbor_messy/score.py', 'baseline-2026-12-07.json'], {
    env: { ...process.env, SCORES_OUT: join(dir, 'scores.md'), SUMMARY_OUT: join(dir, 's.json') },
    encoding: 'utf8',
  })
  expect(readFileSync('eval/arbor_messy/results/scores.md', 'utf8')).toBe(before)
})

// Refocus 4F.5: flags worth reading.
it('fails when fewer than half the flags were real problems', () => {
  const f = { ...floor, flagsRealShare: 0.5, wrongTenfoldUnflagged: 0 }
  expect(check({ ...atFloor, flagsJudged: 27, flagsReal: 17, wrongTenfoldUnflagged: 0 }, f)).toEqual([])
  expect(check({ ...atFloor, flagsJudged: 27, flagsReal: 13, wrongTenfoldUnflagged: 0 }, f)).toEqual([
    'Flags worth reading: 13 of 27 (48.1%) were real problems, below the floor of 50%.',
  ])
})

it('fails when a value wrong by ten times or more is not flagged', () => {
  const f = { ...floor, flagsRealShare: 0.5, wrongTenfoldUnflagged: 0 }
  expect(check({ ...atFloor, flagsJudged: 10, flagsReal: 10, wrongTenfoldUnflagged: 1 }, f)).toEqual([
    'Values wrong by ten times or more with no flag: 1; the floor allows 0.',
  ])
})
