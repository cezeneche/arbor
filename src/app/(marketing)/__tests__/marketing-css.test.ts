import { readdirSync, readFileSync, statSync } from 'fs'
import { join, relative } from 'path'

// The public site has one set of type sizes, spaces, corners and shadows, all
// defined as --mk- tokens at the top of marketing.css. It once had 27 font
// sizes, seven corner radii and three shadows, and headings with no weight of
// their own took the portal's 300. This reads the source to keep it that way.

const APP = join(__dirname, '..')
const SRC = join(APP, '..', '..')
const css = readFileSync(join(APP, 'marketing.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const tokens = new Map<string, string>()
for (const [, name, value] of css.matchAll(/^\s*(--mk-[a-z0-9-]+):\s*([^;]+);/gm))
  tokens.set(name, value.trim())
const named = (prefix: string) => [...tokens.keys()].filter(name => name.startsWith(prefix))

/** Every declaration outside the token definitions, as [property, value]. */
const declarations = [...css.matchAll(/(?:^|[{;])\s*([a-z-]+)\s*:\s*([^;{}]+)(?=[;}])/gm)]
  .map(([, property, value]) => [property, value.trim()] as const)
  .filter(([property]) => !property.startsWith('--'))

const valuesOf = (...properties: string[]) =>
  declarations.filter(([property]) => properties.includes(property)).map(([, value]) => value)

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`)
  return at === -1 ? '' : css.slice(at, css.indexOf('}', at))
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
}
const marketingSources = [APP, join(SRC, 'components', 'marketing')].flatMap(sources)

describe('marketing.css scales', () => {
  it('has eight type sizes, two corners and one shadow', () => {
    expect(named('--mk-text-')).toHaveLength(8)
    expect(named('--mk-radius-')).toHaveLength(2)
    expect([...tokens.keys()].filter(name => name === '--mk-shadow')).toHaveLength(1)
  })

  it('uses them everywhere', () => {
    const bad = (values: string[], ok: RegExp) => values.filter(value => !ok.test(value))
    expect(bad(valuesOf('font-size'), /^(var\(--mk-text-[a-z0-9]+\)|inherit|\.9em)$/)).toEqual([])
    expect(bad(valuesOf('border-radius'), /^var\(--mk-radius-[a-z]+\)$/)).toEqual([])
    expect(bad(valuesOf('box-shadow'), /^var\(--mk-(shadow|ring|ring-dark)\)$/)).toEqual([])
    expect(bad(valuesOf('font-weight'), /^var\(--mk-weight-(regular|bold)\)$/)).toEqual([])
    expect(bad(valuesOf('line-height'), /^var\(--mk-leading-[a-z]+\)$/)).toEqual([])
    expect(bad(valuesOf('letter-spacing'), /^(normal|var\(--mk-tracking-[a-z]+\))$/)).toEqual([])
  })

  it('spaces things from the spacing scale, not one-off pixel values', () => {
    const spacing = declarations.filter(([property]) =>
      /^(gap|row-gap|column-gap|padding|margin)/.test(property),
    )
    const offenders = spacing.filter(([, value]) => /\d(px|rem|%)/.test(value)).map(d => d.join(': '))
    expect(offenders).toEqual([])
  })

  it('uses every token it defines', () => {
    const all = css + marketingSources.map(path => readFileSync(path, 'utf8')).join('\n')
    expect([...tokens.keys()].filter(name => !all.includes(`var(${name})`))).toEqual([])
  })
})

describe('marketing.css rules the pages depend on', () => {
  it('gives every heading its own weight', () => {
    expect(rule('.mk-site :is(h1, h2, h3)')).toContain('font-weight: var(--mk-weight-bold)')
  })

  it('makes links in text look like links, and shows list bullets', () => {
    expect(rule('.mk-site main a:not(.mk-button)')).toContain('text-decoration-line: underline')
    expect(rule('.mk-site main ul')).toContain('list-style: disc')
  })

  it('tells the three evidence labels apart by background and border', () => {
    const background = (name: string) => /background: ([^;]+);/.exec(rule(`.mk-site .mk-tier-${name}`))?.[1]
    const backgrounds = ['verified', 'declared', 'estimated'].map(background)
    expect(backgrounds.every(Boolean)).toBe(true)
    expect(new Set(backgrounds).size).toBe(3)
    expect(rule('.mk-site .mk-tier-estimated')).toContain('dashed')
  })

  it('keeps raw colours and the portal’s type out of the marketing pages', () => {
    const offenders = marketingSources.filter(path => {
      const source = readFileSync(path, 'utf8')
      return /#[0-9A-Fa-f]{6}\b|rgba?\(/.test(source) || source.includes('@/lib/design-system')
    })
    expect(offenders.map(path => relative(SRC, path))).toEqual([])
  })
})
