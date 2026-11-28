import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

// What keeps the public pages from all being the same page (design audit, 28
// November 2026): small-capital labels are rare, plans are not ranked without a
// reason, cards are for things a reader compares, and no styling is left behind.

const APP = join(__dirname, '..')
const COMPONENTS = join(APP, '..', '..', 'components', 'marketing')
const css = readFileSync(join(APP, 'marketing.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
    return path.endsWith('.tsx') ? [path] : []
  })
}
const pages = sources(APP).filter(path => path.endsWith('page.tsx'))
const everything = [...sources(APP), ...sources(COMPONENTS)]
  .map(path => readFileSync(path, 'utf8'))
  .join('\n')

test('no page has more than three small-capital labels', () => {
  const heavy = pages
    .map(path => [relative(APP, path), readFileSync(path, 'utf8').split('mk-eyebrow').length - 1] as const)
    // "mk-eyebrow mk-eyebrow-light" is one label.
    .map(
      ([path, n]) =>
        [path, n - (readFileSync(join(APP, path), 'utf8').split('mk-eyebrow-light').length - 1)] as const,
    )
    .filter(([, n]) => n > 3)
  expect(heavy).toEqual([])
})

test('no plan is picked out', () => {
  expect(css + everything).not.toMatch(/mk-plan-featured|highlighted/)
})

test('cards are for plans, the two audiences and forms only', () => {
  const cards = new Set([...everything.matchAll(/mk-[a-z-]*card\b/g)].map(match => match[0]))
  expect([...cards].sort()).toEqual(['mk-audience-card', 'mk-plan-card', 'mk-request-card'])
})

test('the stylesheet and the pages name the same classes', () => {
  // mk-tier-verified and the like are built from a name.
  const styled = new Set([...css.matchAll(/\.(mk-[a-z-]+)/g)].map(match => match[1]))
  const used = new Set([...everything.matchAll(/(?<![-/#\w])mk-[a-z-]+[a-z]/g)].map(match => match[0]))
  const composed = /^mk-tier(-(verified|declared|estimated))?$/
  expect([...styled].filter(name => !used.has(name) && !composed.test(name))).toEqual([])
  expect([...used].filter(name => !styled.has(name) && !composed.test(name))).toEqual([])
})
