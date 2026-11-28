import type { MetadataRoute } from 'next'
import { publicOrigin } from '@/lib/public-origin'

// Public pages may be indexed. Token links (shared data, supplier forms), the
// API and the sign-in pages may not: a token URL is a credential.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/share/',
        '/submit/',
        '/supplier/',
        '/sso/',
        '/login',
        '/signup',
        '/forgot-password',
        '/reset-password',
        '/verify-email',
        '/2fa-verify',
      ],
    },
    sitemap: `${publicOrigin()}/sitemap.xml`,
  }
}
