// One workspace for every role (refocus 4H). The menu is the same for every
// role: Inbox, Review, Data, Export, Settings. Operators keep Enquiries and
// Matches. Approved by the owner (O7, 21 December 2026) and everyone's menu
// since 4H.6, which also moved the old addresses.
import type { NavLink } from '@/lib/nav'

const INBOX: NavLink = { href: '/inbox', label: 'Inbox', match: ['/upload', '/documents'] }
const REVIEW: NavLink = { href: '/review', label: 'Review' }
const DATA: NavLink = { href: '/data', label: 'Data', match: ['/records', '/definitions', '/supply-chain'] }
const EXPORT: NavLink = {
  href: '/export',
  label: 'Export',
  match: ['/shares', '/access', '/settings/api-keys', '/settings/webhooks'],
}
const SETTINGS: NavLink = { href: '/settings', label: 'Settings' }

export function workspaceLinks(opts: { isPlatformAdmin: boolean }): NavLink[] {
  return [
    INBOX,
    REVIEW,
    DATA,
    EXPORT,
    ...(opts.isPlatformAdmin
      ? [
          { href: '/admin/enquiries', label: 'Enquiries' },
          { href: '/admin/matches', label: 'Matches' },
        ]
      : []),
    SETTINGS,
  ]
}

export function workspaceLinkActive(link: NavLink, pathname: string): boolean {
  // A document's review and its source view belong to Review, though their
  // addresses sit under /upload.
  if (/^\/upload\/[^/]+\/(review|source)(?:\/|$)/.test(pathname)) return link.href === '/review'
  // The key and webhook settings belong to Export, not Settings.
  if (link.href === '/settings' && /^\/settings\/(api-keys|webhooks)(?:\/|$)/.test(pathname)) return false
  const prefixes = [link.href, ...(link.match ?? [])]
  return prefixes.some(p => pathname === p || pathname.startsWith(p + '/'))
}

/** Where everyone lands: after signing in, and from the old home (refocus 4H.6). */
export const HOME = '/inbox'

/**
 * Where an old address now lives (refocus 4H.6), keeping what it was showing,
 * or null when the page lives on where it was, inside one of the new sections.
 */
export function newAddressFor(path: string, params: URLSearchParams): string | null {
  const keep = (names: string[], extra: Record<string, string> = {}) => {
    const out = new URLSearchParams(extra)
    for (const n of names) {
      const v = params.get(n)
      if (v) out.set(n, v)
    }
    const qs = out.toString()
    return `${HOME}${qs ? `?${qs}` : ''}`
  }
  if (path === '/dashboard') {
    const q = params.get('q')?.trim()
    return q ? `/data?q=${encodeURIComponent(q)}` : HOME
  }
  if (path === '/upload') return keep(['type', 'documents', 'page'])
  if (path === '/documents') return keep(['page'], { documents: 'open' })
  return null
}
