import { getNavLinks, isLinkActive, showsCbam } from '@/lib/nav'

// CBAM is parked (refocus 2.3). Tests of the CBAM menu run with it switched on.
function withCbamOn(fn: () => void): () => void {
  return () => {
    process.env.ARBOR_FEATURES_ON = 'cbam'
    try {
      fn()
    } finally {
      delete process.env.ARBOR_FEATURES_ON
    }
  }
}

// Uploads contains the upload form and document history. While the buyer
// network is parked (refocus 2.5), Sharing takes the place of Requests, which
// held it, and buyers have no Suppliers page.

describe('getNavLinks — supplier spine', () => {
  const links = getNavLinks('SUPPLIER')
  const labels = links.map(l => l.label)
  const hrefs = links.map(l => l.href)

  it('keeps Records and Uploads separate, with Sharing in place of the parked Requests', () => {
    expect(labels).toEqual(['Home', 'Records', 'Uploads', 'Review', 'Sharing', 'Settings'])
    expect(hrefs).toContain('/shares')
    expect(hrefs).not.toContain('/requests')
  })

  it(
    'adds CBAM after Sharing when it is relevant to the organisation',
    withCbamOn(() => {
      expect(getNavLinks('SUPPLIER', { showCbam: true }).map(l => l.label)).toEqual([
        'Home',
        'Records',
        'Uploads',
        'Review',
        'Sharing',
        'CBAM',
        'Settings',
      ])
    }),
  )

  it('does not surface reads-not-fills tools in primary nav', () => {
    expect(hrefs).not.toContain('/benchmarks')
    expect(hrefs).not.toContain('/activity')
    expect(hrefs).not.toContain('/analytics')
    expect(hrefs).not.toContain('/query')
    expect(hrefs).not.toContain('/inbound-requests')
    // /shares is top-level as Sharing while the buyer network is parked (refocus 2.5).
    expect(hrefs).not.toContain('/questionnaires')
  })
})

describe('getNavLinks — buyer spine', () => {
  const links = getNavLinks('BUYER')
  const labels = links.map(l => l.label)
  const hrefs = links.map(l => l.href)

  it('keeps the buyer-only surfaces alongside Records and Uploads', () => {
    expect(labels).toEqual(['Home', 'Records', 'Uploads', 'Review', 'Sharing', 'Export', 'Settings'])
    expect(hrefs).not.toContain('/supply-chain')
  })

  it(
    'adds CBAM after Entity network when it is relevant to the organisation',
    withCbamOn(() => {
      expect(getNavLinks('BUYER', { showCbam: true }).map(l => l.label)).toEqual([
        'Home',
        'Records',
        'Uploads',
        'Review',
        'Sharing',
        'CBAM',
        'Export',
        'Settings',
      ])
    }),
  )

  it('moves reads-not-fills tools (Benchmarks, Activity, Access) under Settings', () => {
    expect(hrefs).not.toContain('/benchmarks')
    expect(hrefs).not.toContain('/activity')
    expect(hrefs).not.toContain('/access')
    expect(hrefs).not.toContain('/query')
    expect(hrefs).not.toContain('/analytics')
  })
})

describe('isLinkActive', () => {
  const supplier = getNavLinks('SUPPLIER')
  const sharing = supplier.find(l => l.href === '/shares')!
  const overview = supplier.find(l => l.href === '/dashboard')!
  const records = supplier.find(l => l.href === '/records')!

  it('marks Sharing active on its pages, and Settings on access control', () => {
    expect(isLinkActive(sharing, '/shares')).toBe(true)
    expect(isLinkActive(sharing, '/shares/s1')).toBe(true)
    expect(
      isLinkActive(
        supplier.find(l => l.href === '/settings')!,
        '/access',
      ),
    ).toBe(true)
  })

  it('keeps only Review active for the queue and individual document reviews', () => {
    for (const entityType of ['SUPPLIER', 'BUYER'] as const) {
      const links = getNavLinks(entityType)
      for (const path of ['/review', '/upload/doc/review', '/upload/doc/review/']) {
        expect(links.filter(link => isLinkActive(link, path)).map(link => link.label)).toEqual(['Review'])
      }
      for (const path of ['/upload', '/documents', '/documents/doc', '/upload/doc/review-copy']) {
        expect(links.filter(link => isLinkActive(link, path)).map(link => link.label)).toEqual(['Uploads'])
      }
    }
  })

  it('does not mark Overview active on other top-level routes', () => {
    expect(isLinkActive(overview, '/dashboard')).toBe(true)
    expect(isLinkActive(overview, '/records')).toBe(false)
  })

  it('marks a link active on its own sub-routes', () => {
    expect(isLinkActive(records, '/records')).toBe(true)
    expect(isLinkActive(records, '/records/abc')).toBe(true)
    expect(isLinkActive(records, '/shares')).toBe(false)
  })

  it('marks Records active on Definitions — what the records mean folds into Records', () => {
    // Definitions describes the stored records rather than being a seventh verb,
    // so it gets the same treatment Query and Data quality already have and the
    // spine stays six items wide.
    expect(isLinkActive(records, '/definitions')).toBe(true)
  })
})

// CBAM
//
// CBAM is its own section. Its screens are views of that one section, reached by
// the same quiet ?view= toggle Records uses for Trends and Benchmarks — so the
// nav link stays active across them and no sub-navigation is introduced.

describe('CBAM section', () => {
  beforeEach(() => {
    process.env.ARBOR_FEATURES_ON = 'cbam'
  })
  afterEach(() => {
    delete process.env.ARBOR_FEATURES_ON
  })

  it('appears for both entity types when relevant', () => {
    for (const type of ['SUPPLIER', 'BUYER'] as const) {
      expect(getNavLinks(type, { showCbam: true }).map(l => l.label)).toContain('CBAM')
    }
  })

  it('sits between Sharing and Settings, not at the end', () => {
    const labels = getNavLinks('SUPPLIER', { showCbam: true }).map(l => l.label)
    expect(labels.indexOf('CBAM')).toBeGreaterThan(labels.indexOf('Sharing'))
    expect(labels.indexOf('CBAM')).toBeLessThan(labels.indexOf('Settings'))
  })

  it('is a top-level section, not nested under another', () => {
    const cbam = getNavLinks('SUPPLIER', { showCbam: true }).find(l => l.label === 'CBAM')
    expect(cbam?.href).toBe('/cbam')
  })

  it('stays active across its views and its case pages', () => {
    const cbam = getNavLinks('SUPPLIER', { showCbam: true }).find(l => l.label === 'CBAM')!
    expect(isLinkActive(cbam, '/cbam')).toBe(true)
    expect(isLinkActive(cbam, '/cbam/case-123')).toBe(true)
  })

  it('is not activated by an unrelated route that shares a prefix', () => {
    const cbam = getNavLinks('SUPPLIER', { showCbam: true }).find(l => l.label === 'CBAM')!
    expect(isLinkActive(cbam, '/cbam-guide')).toBe(false)
  })

  it('does not claim Records', () => {
    // CBAM cases, consignments and goods lines are not records and must not be
    // pushed into Arbor's record model.
    const records = getNavLinks('SUPPLIER', { showCbam: true }).find(l => l.href === '/records')!
    expect(isLinkActive(records, '/cbam')).toBe(false)
  })
})

// CBAM sat in every organisation's navigation, though most suppliers never
// import CBAM goods — a section the simplicity rule (PRD §7) says should not be
// there until it means something to them.
describe('showsCbam', () => {
  it('is hidden for an organisation with no CBAM activity that has not asked for it', () => {
    expect(showsCbam({ enabled: false, cbamDocuments: 0, caseLinks: 0 })).toBe(false)
  })

  it('shows once the organisation switches it on, before any document', () => {
    expect(showsCbam({ enabled: true, cbamDocuments: 0, caseLinks: 0 })).toBe(true)
  })

  it('shows once a customs or CBAM declaration has been uploaded', () => {
    expect(showsCbam({ enabled: false, cbamDocuments: 1, caseLinks: 0 })).toBe(true)
  })

  it('shows while the organisation has a case', () => {
    expect(showsCbam({ enabled: false, cbamDocuments: 0, caseLinks: 1 })).toBe(true)
  })
})

// Enquiries is for platform operators only, and sits in the nav like any
// other link so it looks and behaves the same.
describe('operator links', () => {
  it('adds Enquiries and Matches for platform operators only', () => {
    for (const entityType of ['SUPPLIER', 'BUYER'] as const) {
      const operator = getNavLinks(entityType, { isPlatformAdmin: true })
      expect(operator[operator.length - 3]).toEqual({ href: '/admin/enquiries', label: 'Enquiries' })
      expect(operator[operator.length - 2]).toEqual({ href: '/admin/matches', label: 'Matches' })
      expect(operator[operator.length - 1]).toMatchObject({ href: '/settings', label: 'Settings' })
    }
    for (const entityType of ['SUPPLIER', 'BUYER'] as const) {
      const hrefs = getNavLinks(entityType).map(l => l.href)
      expect(hrefs).not.toContain('/admin/enquiries')
      // Matches pair companies across organisations; a customer must never see one.
      expect(hrefs).not.toContain('/admin/matches')
    }
  })
})

// Refocus 2.3: while CBAM is switched off, its menu entry never shows.
it('never shows CBAM while it is switched off, even for an organisation with CBAM activity', () => {
  for (const type of ['SUPPLIER', 'BUYER'] as const) {
    expect(getNavLinks(type, { showCbam: true }).map(l => l.label)).not.toContain('CBAM')
  }
})
