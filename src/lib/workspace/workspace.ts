// One workspace for every role (refocus 4H). The menu is the same for every
// role: Inbox, Review, Data, Export, Settings. Operators keep Enquiries and
// Matches. Shown only to whoever turns the preview on, until the owner approves
// it (O7); then 4H.6 makes it everyone's menu and redirects the old addresses.
import type { NavLink } from '@/lib/nav'

/** The preview is per person: a cookie its owner sets from Settings. */
export const WORKSPACE_COOKIE = 'arbor_workspace_preview'

export function workspaceOn(cookieValue: string | undefined): boolean {
  return cookieValue === 'on'
}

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
