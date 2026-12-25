// Refocus 4H.6, 4H.10: one menu for every role. Overview, Documents, Records,
// Export, Settings; staff pages are reached from Settings; CBAM, while it is
// switched on and in use, before Settings. The old addresses light the section they now
// belong to.
import { getNavLinks, isLinkActive, showsCbam } from '../nav'

const labels = (links: { label: string }[]) => links.map(l => l.label)

describe('the menu', () => {
  afterEach(() => {
    delete process.env.ARBOR_FEATURES_ON
  })

  it('is the same for a supplier and a buyer', () => {
    const menu = ['Overview', 'Documents', 'Records', 'Export', 'Settings']
    expect(labels(getNavLinks('SUPPLIER'))).toEqual(menu)
    expect(labels(getNavLinks('BUYER'))).toEqual(menu)
  })

  it('staff see the same menu: their pages are reached from Settings (4H.10)', () => {
    expect(labels(getNavLinks('SUPPLIER', { isPlatformAdmin: true }))).toEqual([
      'Overview',
      'Documents',
      'Records',
      'Export',
      'Settings',
    ])
  })

  it('CBAM shows before Settings only when switched on and in use', () => {
    expect(labels(getNavLinks('SUPPLIER', { showCbam: true }))).not.toContain('CBAM')
    process.env.ARBOR_FEATURES_ON = 'cbam'
    expect(labels(getNavLinks('SUPPLIER', { showCbam: true }))).toEqual([
      'Overview',
      'Documents',
      'Records',
      'Export',
      'CBAM',
      'Settings',
    ])
    expect(labels(getNavLinks('SUPPLIER', { showCbam: false }))).not.toContain('CBAM')
  })
})

describe('isLinkActive', () => {
  const links = getNavLinks('BUYER')
  const active = (path: string) => links.filter(l => isLinkActive(l, path)).map(l => l.label)

  it('old addresses light the section they belong to, and only that one', () => {
    expect(active('/overview')).toEqual(['Overview'])
    expect(active('/upload')).toEqual(['Documents'])
    expect(active('/documents')).toEqual(['Documents'])
    expect(active('/upload/doc-1/review')).toEqual(['Documents'])
    expect(active('/upload/doc-1/source')).toEqual(['Documents'])
    expect(active('/records')).toEqual(['Records'])
    expect(active('/definitions')).toEqual(['Records'])
    expect(active('/admin/enquiries')).toEqual(['Settings'])
    expect(active('/shares')).toEqual(['Export'])
    expect(active('/access')).toEqual(['Export'])
    expect(active('/settings/api-keys')).toEqual(['Export'])
    expect(active('/settings/webhooks')).toEqual(['Export'])
    expect(active('/settings')).toEqual(['Settings'])
    expect(active('/settings/sso')).toEqual(['Settings'])
  })

  it('is not activated by a route that only shares a prefix', () => {
    expect(active('/overviews')).toEqual([])
    expect(active('/recordsx')).toEqual([])
  })
})

describe('showsCbam', () => {
  it('is hidden for an organisation with no CBAM activity that has not asked for it', () => {
    expect(showsCbam({ enabled: false, cbamDocuments: 0, caseLinks: 0 })).toBe(false)
  })
  it('shows once the organisation switches it on, before any document', () => {
    expect(showsCbam({ enabled: true, cbamDocuments: 0, caseLinks: 0 })).toBe(true)
  })
  it('shows once there is CBAM activity', () => {
    expect(showsCbam({ enabled: false, cbamDocuments: 1, caseLinks: 0 })).toBe(true)
    expect(showsCbam({ enabled: false, cbamDocuments: 0, caseLinks: 2 })).toBe(true)
  })
})
