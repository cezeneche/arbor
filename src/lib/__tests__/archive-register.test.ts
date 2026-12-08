import { existsSync, readFileSync } from 'node:fs'

// Refocus 3.8: every archived group is in the register, and what the register
// says was removed really is gone from the code.
const register = readFileSync('docs/archive/README.md', 'utf8')
const archived = register.slice(register.indexOf('## Archived code'))
const rows = [...archived.matchAll(/^\| ([^|]+) \| (3\.\d) \| (#[\d, #]+) \| (.+) \|$/gm)]

it('lists every archive item of Phase 3, each with its pull request', () => {
  expect(rows.map(r => r[2]).sort()).toEqual(['3.1', '3.2', '3.3', '3.4', '3.5', '3.7'])
})

it('lists only paths that are gone from the code', () => {
  const removed = rows
    .filter(r => r[2] !== '3.7')
    .flatMap(r => [...r[4].split('(and')[0].matchAll(/`([^`]+)`/g)].map(m => m[1]))
  expect(removed.length).toBeGreaterThan(10)
  expect(removed.filter(path => existsSync(path))).toEqual([])
})
