// One workspace for every role (refocus 4H), the same menu for everyone:
// Overview, Documents, Records, Export, Settings. The owner's changes of 25
// December 2026 (4H.10): Overview first, with what needs a person; Documents
// holds upload with the review list below it; Data is called Records; the
// staff pages (Enquiries, Matches) leave the menu and are reached from Settings.
import type { NavLink } from '@/lib/nav'

const OVERVIEW: NavLink = { href: '/overview', label: 'Overview' }
const DOCUMENTS: NavLink = { href: '/documents', label: 'Documents', match: ['/upload'] }
const RECORDS: NavLink = { href: '/records', label: 'Records', match: ['/definitions', '/supply-chain'] }
const EXPORT: NavLink = {
  href: '/export',
  label: 'Export',
  match: ['/shares', '/access', '/settings/api-keys', '/settings/webhooks'],
}
const SETTINGS: NavLink = { href: '/settings', label: 'Settings', match: ['/admin'] }

/** The same for every role; staff reach their pages from Settings. */
export function workspaceLinks(): NavLink[] {
  return [OVERVIEW, DOCUMENTS, RECORDS, EXPORT, SETTINGS]
}

export function workspaceLinkActive(link: NavLink, pathname: string): boolean {
  // The key and webhook settings belong to Export, not Settings.
  if (link.href === '/settings' && /^\/settings\/(api-keys|webhooks)(?:\/|$)/.test(pathname)) return false
  const prefixes = [link.href, ...(link.match ?? [])]
  return prefixes.some(p => pathname === p || pathname.startsWith(p + '/'))
}

/** Where everyone lands: after signing in, and from the old homes. */
export const HOME = '/overview'

/** Where documents are added and checked. */
export const DOCUMENTS_PAGE = '/documents'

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
  // What was shown on the old Inbox and Uploads pages now lives on Documents.
  const documentsShown = ['type', 'documents', 'page'].some(n => params.get(n))
  if (path === '/dashboard') return search() ?? HOME
  if (path === '/inbox') return documentsShown ? keep(DOCUMENTS_PAGE, ['type', 'documents', 'page']) : HOME
  if (path === '/upload') return keep(DOCUMENTS_PAGE, ['type', 'documents', 'page'])
  if (path === '/review') return DOCUMENTS_PAGE
  if (path === '/data') return search() ?? '/records'
  return null
}
