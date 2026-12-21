// Refocus 4H.6: one menu for every role. Inbox, Review, Data, Export,
// Settings; operators keep Enquiries and Matches; CBAM, while it is switched on
// and in use, before Settings. The old addresses light the section they now
// belong to.
import { getNavLinks, isLinkActive, showsCbam } from '../nav'

const labels = (links: { label: string }[]) => links.map(l => l.label)

describe('the menu', () => {
  afterEach(() => {
    delete process.env.ARBOR_FEATURES_ON
  })

  it('is the same for a supplier and a buyer', () => {
    expect(labels(getNavLinks('SUPPLIER'))).toEqual(['Inbox', 'Review', 'Data', 'Export', 'Settings'])
    expect(labels(getNavLinks('BUYER'))).toEqual(['Inbox', 'Review', 'Data', 'Export', 'Settings'])
  })

  it('operators keep Enquiries and Matches', () => {
    expect(labels(getNavLinks('SUPPLIER', { isPlatformAdmin: true }))).toEqual([
      'Inbox',
      'Review',
      'Data',
      'Export',
      'Enquiries',
      'Matches',
      'Settings',
    ])
  })

  it('CBAM shows before Settings only when switched on and in use', () => {
    expect(labels(getNavLinks('SUPPLIER', { showCbam: true }))).not.toContain('CBAM')
    process.env.ARBOR_FEATURES_ON = 'cbam'
    expect(labels(getNavLinks('SUPPLIER', { showCbam: true }))).toEqual([
      'Inbox',
      'Review',
      'Data',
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
    expect(active('/inbox')).toEqual(['Inbox'])
    expect(active('/upload')).toEqual(['Inbox'])
    expect(active('/documents')).toEqual(['Inbox'])
    expect(active('/review')).toEqual(['Review'])
    expect(active('/upload/doc-1/review')).toEqual(['Review'])
    expect(active('/upload/doc-1/source')).toEqual(['Review'])
    expect(active('/records')).toEqual(['Data'])
    expect(active('/definitions')).toEqual(['Data'])
    expect(active('/data')).toEqual(['Data'])
    expect(active('/shares')).toEqual(['Export'])
    expect(active('/access')).toEqual(['Export'])
    expect(active('/settings/api-keys')).toEqual(['Export'])
    expect(active('/settings/webhooks')).toEqual(['Export'])
    expect(active('/settings')).toEqual(['Settings'])
    expect(active('/settings/sso')).toEqual(['Settings'])
  })

  it('is not activated by a route that only shares a prefix', () => {
    expect(active('/inboxes')).toEqual([])
    expect(active('/database')).toEqual([])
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
