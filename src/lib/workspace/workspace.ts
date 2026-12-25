// One workspace for every role (refocus 4H), the same menu for everyone:
// Overview, Uploads, Records, Export, Settings. The owner's changes of 25
// December 2026: Overview first, with what needs urgent attention (4H.10,
// 4H.11); Uploads for adding files and the history of every document; Records
// with the review list above the saved records; the staff pages (Enquiries,
// Matches) off the menu, reached from Settings.
import type { NavLink } from '@/lib/nav'

const OVERVIEW: NavLink = { href: '/overview', label: 'Overview' }
const UPLOADS: NavLink = { href: '/uploads', label: 'Uploads', match: ['/upload'] }
const RECORDS: NavLink = { href: '/records', label: 'Records', match: ['/definitions', '/supply-chain'] }
const EXPORT: NavLink = {
  href: '/export',
  label: 'Export',
  match: ['/shares', '/access', '/settings/api-keys', '/settings/webhooks'],
}
const SETTINGS: NavLink = { href: '/settings', label: 'Settings', match: ['/admin'] }

/** The same for every role; staff reach their pages from Settings. */
export function workspaceLinks(): NavLink[] {
  return [OVERVIEW, UPLOADS, RECORDS, EXPORT, SETTINGS]
}

export function workspaceLinkActive(link: NavLink, pathname: string): boolean {
  // Checking one document belongs to Records, where the review list is,
  // though its address sits under /upload.
  if (/^\/upload\/[^/]+\/(review|source)(?:\/|$)/.test(pathname)) return link.href === '/records'
  // The key and webhook settings belong to Export, not Settings.
  if (link.href === '/settings' && /^\/settings\/(api-keys|webhooks)(?:\/|$)/.test(pathname)) return false
  const prefixes = [link.href, ...(link.match ?? [])]
  return prefixes.some(p => pathname === p || pathname.startsWith(p + '/'))
}

/** Where everyone lands: after signing in, and from the old homes. */
export const HOME = '/overview'

/** Where files are added. */
export const UPLOADS_PAGE = '/uploads'

/** Where everything waiting for a person is listed, above the saved records. */
export const REVIEW_LIST = '/records#review'

/**
 * Where an old address now lives (refocus 4H.6), keeping what it was showing,
 * or null when the page lives on where it was, inside one of the new sections.
 */
export function newAddressFor(path: string, params: URLSearchParams): string | null {
  const keep = (to: string, names: string[]) => {
    const out = new URLSearchParams()
    for (const n of names) {
      const v = params.get(n)
      if (v) out.set(n, v)
    }
    const qs = out.toString()
    return `${to}${qs ? `?${qs}` : ''}`
  }
  const search = () => {
    const q = params.get('q')?.trim()
    return q ? `/records?q=${encodeURIComponent(q)}` : null
  }
  // What the old Inbox, Upload and Documents pages showed now lives on Uploads;
  // their review list lives on Records.
  const uploadsShown = ['type', 'documents', 'page'].some(n => params.get(n))
  const uploads = () => keep(UPLOADS_PAGE, ['type', 'documents', 'page'])
  if (path === '/dashboard') return search() ?? HOME
  if (path === '/inbox') return uploadsShown ? uploads() : HOME
  if (path === '/upload') return uploads()
  if (path === '/documents') {
    const show = params.get('show')
    return show ? `/records?show=${encodeURIComponent(show)}#review` : uploads()
  }
  if (path === '/review') return REVIEW_LIST
  if (path === '/data') return search() ?? '/records'
  return null
}
