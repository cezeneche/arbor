// The site's canonical origin, without a trailing slash. NEXT_PUBLIC_APP_URL is
// required in production (src/lib/production-env.ts).
export function publicOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
}
