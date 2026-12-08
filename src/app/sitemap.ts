import type { MetadataRoute } from 'next'
import { publicOrigin } from '@/lib/public-origin'
import { parkedFor } from '@/lib/switches'

// The public site. A new marketing page is added here by hand; the test checks
// every entry is reachable without signing in.
const PAGES = [
  '/',
  '/how-it-works',
  '/cbam-compliance',
  '/pricing',
  '/about',
  '/security',
  '/institutional',
  '/request-access',
  '/docs/api',
  '/legal/terms',
  '/legal/privacy',
  '/legal/dpa',
]

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = publicOrigin()
  // A parked page is not offered to search engines (refocus 2.6).
  return PAGES.filter(path => !parkedFor(path)).map(path => ({
    url: path === '/' ? origin : `${origin}${path}`,
  }))
}
