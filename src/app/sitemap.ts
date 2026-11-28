import type { MetadataRoute } from 'next'
import { publicOrigin } from '@/lib/public-origin'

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
  return PAGES.map(path => ({ url: path === '/' ? origin : `${origin}${path}` }))
}
