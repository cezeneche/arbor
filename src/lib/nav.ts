import { visibleLinks } from '@/lib/switches'
import { workspaceLinkActive, workspaceLinks } from '@/lib/workspace/workspace'

// The menu (refocus 4H.6, 4H.10): one workspace for every role. Overview is
// the home (what needs you, documents and records at a glance), Documents is
// adding files with everything waiting for a person below, Records is what was
// saved, and Export is every way it leaves. src/lib/workspace/.

export type EntityType = 'SUPPLIER' | 'BUYER'

export type NavLink = {
  href: string
  label: string
  /** Additional path prefixes that also mark this link active (grouped routes). */
  match?: string[]
}

// CBAM is its own section, and its screens are views of one section rather than
// separate destinations — the same quiet ?view= toggle Records uses for Trends
// and Benchmarks, not tabs and not a nested nav.
//
// This is a deliberate override of the integration plan, which put CBAM under a
// parent Emissions section. The cost is a URL migration if a second emissions
// module ever arrives; the gain is that the thing users actually came for is one
// click away rather than two, and the section reads the way the rest of the
// product already does.
//
// CBAM cases, consignments, goods lines, installations and declarations live
// entirely under here. They are not records and are not pushed into arbor's
// record model.
const CBAM: NavLink = { href: '/cbam', label: 'CBAM' }

/**
 * Whether CBAM belongs in this organisation's navigation. Most suppliers never
 * import CBAM goods, and a section that means nothing to them is exactly what
 * the simplicity rule (PRD §7) keeps out. It appears once the organisation
 * switches it on — the scope check is useful before any document exists — or
 * as soon as there is CBAM activity: a customs or CBAM declaration, or a case.
 */
export function showsCbam(org: { enabled: boolean; cbamDocuments: number; caseLinks: number }): boolean {
  return org.enabled || org.cbamDocuments > 0 || org.caseLinks > 0
}

/**
 * The menu (refocus 4H.6, 4H.10): the same for every role. Overview,
 * Documents, Records, Export, Settings; CBAM, while it is switched on and in
 * use, before Settings. Staff pages are reached from Settings. Parked links never show.
 */
export function getNavLinks(
  _entityType: EntityType,
  opts: { showCbam?: boolean; isPlatformAdmin?: boolean } = {},
): NavLink[] {
  const links = workspaceLinks()
  if (opts.showCbam)
    links.splice(
      links.findIndex(l => l.href === '/settings'),
      0,
      CBAM,
    )
  return visibleLinks(links)
}

export const isLinkActive = workspaceLinkActive
