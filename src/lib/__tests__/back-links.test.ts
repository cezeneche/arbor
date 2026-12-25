// Every screen that sits underneath another screen can be left in one click.
// The parent map is the single source of truth so no sub-page invents its own
// wording or points somewhere the nav does not.

import { parentOf, PORTAL_PARENTS } from '../back-links'
import { parkedFor } from '@/lib/switches'
import { getNavLinks } from '../nav'

describe('parentOf', () => {
  // The buyer network's pages are parked (refocus 2.5). These cases describe
  // where they go back to when it is switched on.
  const withNetworkOn = (fn: () => void) => () => {
    process.env.ARBOR_FEATURES_ON = 'buyer-network'
    try {
      fn()
    } finally {
      delete process.env.ARBOR_FEATURES_ON
    }
  }

  it('sends a settings sub-page back to Settings, and the ways data leaves back to Export (4H.6)', () => {
    expect(parentOf('/settings/sso')).toEqual({ href: '/settings', label: 'Settings' })
    expect(parentOf('/settings/webhooks')).toEqual({ href: '/settings', label: 'Settings' })
    expect(parentOf('/settings/api-keys')).toEqual({ href: '/settings', label: 'Settings' })
    expect(parentOf('/shares')).toEqual({ href: '/export', label: 'Export' })
    expect(parentOf('/access')).toEqual({ href: '/export', label: 'Export' })
  })

  it(
    'sends the request family back to Requests, when the buyer network is on',
    withNetworkOn(() => {
      expect(parentOf('/questionnaires')?.href).toBe('/requests')
      expect(parentOf('/inbound-requests')?.href).toBe('/requests')
      expect(parentOf('/requests/data')?.href).toBe('/requests')
    }),
  )

  it(
    'sends a questionnaire back to the questionnaire list, not straight to Requests',
    withNetworkOn(() => {
      // Deepest match wins, so a two-level page steps back one level at a time.
      expect(parentOf('/questionnaires/cdp-climate')).toEqual({
        href: '/questionnaires',
        label: 'Questionnaires',
      })
    }),
  )

  it('sends the wordings back to Records, and a source view back to the review list (4H.10)', () => {
    expect(parentOf('/definitions')).toEqual({ href: '/records', label: 'Records' })
    expect(parentOf('/records')).toBeNull()
    expect(parentOf('/upload/doc_1/source')?.href).toBe('/records#review')
  })

  it(
    'sends supply-chain sub-pages back to the entity network',
    withNetworkOn(() => {
      expect(parentOf('/supply-chain/request')?.href).toBe('/supply-chain')
      expect(parentOf('/supply-chain/abc123/records')?.href).toBe('/supply-chain')
    }),
  )

  it('sends an extraction review back to the documents that produced it', () => {
    expect(parentOf('/upload/doc_123/review')).toEqual({ href: '/records#review', label: 'Records' })
  })

  it('sends reads-not-fills screens back to Settings, where they are linked from', () => {
    expect(parentOf('/activity')?.href).toBe('/settings')
  })

  it('returns null for a top-level nav destination', () => {
    for (const href of [
      '/overview',
      '/documents',
      '/records',
      '/requests',
      '/settings',
      '/export',
      '/supply-chain',
    ]) {
      expect(parentOf(href)).toBeNull()
    }
  })

  it('returns null for an unknown path rather than guessing', () => {
    expect(parentOf('/not-a-real-page')).toBeNull()
  })

  it('ignores a trailing slash', () => {
    expect(parentOf('/definitions/')).toEqual({ href: '/records', label: 'Records' })
  })

  it('never points a sub-page at itself', () => {
    for (const [path, parent] of Object.entries(PORTAL_PARENTS)) {
      expect(parent.href).not.toBe(path)
    }
  })

  it('only ever points at a page that exists in one of the navs', () => {
    const known = new Set([
      ...getNavLinks('SUPPLIER').map(l => l.href),
      ...getNavLinks('BUYER').map(l => l.href),
      // Grouped routes are reachable destinations too, even without a nav slot.
      '/questionnaires',
    ])
    // A parked parent is never offered (below), so only live parents must be in a nav.
    for (const parent of Object.values(PORTAL_PARENTS).filter(p => !parkedFor(p.href, {}))) {
      expect(known.has(parent.href)).toBe(true)
    }
  })

  // Refocus 2.5: Requests is parked, so Sharing (now in the menu) has no back
  // link, and no page offers a way back into a parked feature.
  it('never offers a back link into a parked feature', () => {
    for (const path of [...Object.keys(PORTAL_PARENTS), '/questionnaires/cbam', '/supply-chain/s1/records']) {
      const parent = parentOf(path)
      if (parent) expect(parkedFor(parent.href, {})).toBeNull()
    }
  })
})
