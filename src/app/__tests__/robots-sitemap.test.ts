/**
 * Search engines: the public pages are listed, and the token links (shared data,
 * supplier forms) and the signed-in product are kept out. There was no robots
 * file or sitemap at all.
 */
import robots from '../robots'
import sitemap from '../sitemap'
import { isPublicPath } from '@/lib/public-paths'
import { parkedFor } from '@/lib/switches'

beforeEach(() => {
  process.env.NEXT_PUBLIC_APP_URL = 'https://arbor.example'
})

test('the sitemap lists the public pages on the canonical origin, and only public ones', () => {
  const urls = sitemap().map(e => e.url)
  // The CBAM page is parked (refocus 2.14), so it is not listed.
  for (const path of ['/', '/how-it-works', '/pricing', '/about', '/security']) {
    expect(urls).toContain(`https://arbor.example${path === '/' ? '' : path}`)
  }
  for (const url of urls) expect(isPublicPath(new URL(url).pathname || '/')).toBe(true)
})

test('robots keeps token links, the API and sign-in pages out, and points at the sitemap', () => {
  const r = robots()
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules
  const disallow = ([] as string[]).concat(rule.disallow ?? [])
  for (const p of ['/api/', '/share/', '/submit/', '/supplier/', '/login', '/signup'])
    expect(disallow).toContain(p)
  expect(r.sitemap).toBe('https://arbor.example/sitemap.xml')
})

test('robots.txt and sitemap.xml are reachable without signing in', () => {
  expect(isPublicPath('/robots.txt')).toBe(true)
  expect(isPublicPath('/sitemap.xml')).toBe(true)
})

// Refocus 2.6: a parked page is not offered to search engines.
test('the sitemap lists no parked page', () => {
  for (const url of sitemap().map(e => e.url)) expect(parkedFor(new URL(url).pathname || '/', {})).toBeNull()
})
