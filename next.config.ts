import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'
import { missingProductionEnv } from './src/lib/production-env'

// Production build gate: see src/lib/production-env.ts for what and why.
// Only enforced on Vercel *production* builds so local/preview stay unblocked.
if (process.env.VERCEL_ENV === 'production') {
  const missing = missingProductionEnv(process.env)
  if (missing.length > 0) {
    throw new Error(`Production build blocked — missing required env vars: ${missing.join(', ')}`)
  }
}

// Security headers applied to every response. Table stakes for any
// enterprise procurement / security review (securityheaders.com).
const isDev = process.env.NODE_ENV !== 'production'

const securityHeaders = [
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Next.js requires inline scripts for hydration/styled JSX (kept). 'unsafe-eval'
      // is only needed by the dev HMR runtime, so it is excluded in production to
      // tighten XSS containment.
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.inngest.com https://*.resend.com https://*.supabase.co https://*.upstash.io https://api.anthropic.com https://api.workos.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
]

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  // Tesseract (refocus 4D) runs its engine in a worker thread from its own
  // files, and reads its English model from the package that ships it. Left
  // unbundled, with those files traced into the function that reads documents,
  // so nothing is fetched at run time.
  // The HEIC decoder (refocus 4D.3) loads its WASM from its own files too.
  serverExternalPackages: ['tesseract.js', 'tesseract.js-core', 'heic-decode', 'libheif-js'],
  outputFileTracingIncludes: {
    '/api/inngest': [
      './node_modules/tesseract.js/src/**/*',
      './node_modules/tesseract.js-core/*.{js,wasm}',
      './node_modules/@tesseract.js-data/eng/4.0.0_best_int/*',
      './node_modules/@tesseract.js-data/eng/package.json',
      './node_modules/libheif-js/**/*',
    ],
  },
}

// Sentry: source maps uploaded at build time (SENTRY_AUTH_TOKEN), and browser
// errors sent through /monitoring on our own domain so the CSP need not allow
// Sentry. Runtime settings are in src/lib/sentry-options.ts.
export default withSentryConfig(nextConfig, {
  org: 'nucleos-7q',
  project: 'arbor',
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: '/monitoring',
  webpack: {
    treeshake: { removeDebugLogging: true },
  },
})
