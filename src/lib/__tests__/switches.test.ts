import { NextRequest } from 'next/server'
import {
  PARKED,
  featuresOn,
  parkedFor,
  servedFunctions,
  visibleLinks,
  type ParkedFeature,
} from '@/lib/switches'
import { parkedResponse } from '@/lib/switches-proxy'
import { isPublicPath } from '@/lib/public-paths'
import { readFileSync } from 'node:fs'

// Refocus to-do 2.1: one list of switches. A parked feature is off by default
// and off on the server: its pages and API routes refuse, its scheduled jobs
// stop, its menu links disappear, and its data stays. Naming it in
// ARBOR_FEATURES_ON turns it back on, unchanged.

const sample: ParkedFeature[] = [
  {
    name: 'sample',
    what: 'A sample feature used only by this test',
    paths: ['/sample', '/api/sample', '/api/cron/sample-job'],
    jobs: ['sample-job'],
  },
]

const request = (path: string) => new NextRequest(`https://arbor.test${path}`)

/** Proves, for each feature, that off refuses everything and on restores it. */
function walk(registry: readonly ParkedFeature[]) {
  for (const feature of registry) {
    for (const path of feature.paths) {
      const off = parkedResponse(request(path), {}, registry)
      expect(off).not.toBeNull()
      if (path.startsWith('/api/')) {
        expect(off!.status).toBe(404)
        expect(off!.headers.get('content-type')).toMatch(/json/)
      } else {
        expect(off!.headers.get('x-middleware-rewrite')).toMatch(/\/switched-off$/)
      }
      expect(parkedResponse(request(path), { ARBOR_FEATURES_ON: feature.name }, registry)).toBeNull()
    }
    const jobs = feature.jobs.map(id => ({ id: () => id }))
    expect(servedFunctions(jobs, {}, registry)).toEqual([])
    expect(servedFunctions(jobs, { ARBOR_FEATURES_ON: feature.name }, registry)).toHaveLength(jobs.length)
    const links = feature.paths.filter(p => !p.startsWith('/api/')).map(href => ({ href }))
    expect(visibleLinks(links, {}, registry)).toEqual([])
    expect(visibleLinks(links, { ARBOR_FEATURES_ON: feature.name }, registry)).toEqual(links)
  }
}

describe('the switch rules', () => {
  it('is off by default', () => {
    expect(parkedFor('/sample', {}, sample)?.name).toBe('sample')
  })

  it('covers the page, its sub-pages, its API routes and its cron', () => {
    for (const path of [
      '/sample',
      '/sample/42/edit',
      '/api/sample',
      '/api/sample/x',
      '/api/cron/sample-job',
    ]) {
      expect(parkedFor(path, {}, sample)?.name).toBe('sample')
    }
  })

  it('matches whole path segments only', () => {
    expect(parkedFor('/samples', {}, sample)).toBeNull()
    expect(parkedFor('/api/sampler', {}, sample)).toBeNull()
    expect(parkedFor('/dashboard', {}, sample)).toBeNull()
  })

  it('lets * stand for one path segment, such as an id', () => {
    const withId: ParkedFeature[] = [
      { name: 'consent', what: 'A route with an id in it', paths: ['/api/entities/*/consent'], jobs: [] },
    ]
    expect(parkedFor('/api/entities/e1/consent', {}, withId)?.name).toBe('consent')
    expect(parkedFor('/api/entities/e1/consent/x', {}, withId)?.name).toBe('consent')
    expect(parkedFor('/api/entities/consent', {}, withId)).toBeNull()
    expect(parkedFor('/api/entities/e1/other', {}, withId)).toBeNull()
  })

  it('turns back on when named in ARBOR_FEATURES_ON', () => {
    expect(parkedFor('/sample', { ARBOR_FEATURES_ON: 'other, sample' }, sample)).toBeNull()
    expect(parkedFor('/sample', { ARBOR_FEATURES_ON: 'other' }, sample)?.name).toBe('sample')
  })

  it('reads the list of features switched on leniently', () => {
    expect([...featuresOn({ ARBOR_FEATURES_ON: ' Sample ,, other ' })]).toEqual(['sample', 'other'])
    expect(featuresOn({}).size).toBe(0)
  })

  it('refuses a parked API route with plain JSON, and rewrites a parked page to the switched-off page', async () => {
    const api = parkedResponse(request('/api/sample/7'), {}, sample)!
    expect(api.status).toBe(404)
    expect(await api.json()).toEqual({ error: 'This part of arbor is switched off.', code: 'FEATURE_OFF' })
    const page = parkedResponse(request('/sample/7'), {}, sample)!
    expect(page.headers.get('x-middleware-rewrite')).toBe('https://arbor.test/switched-off')
  })

  it('walks a feature end to end: off refuses page, route, job and link; on restores them', () => {
    walk(sample)
  })

  it('leaves the switched-off page reachable without signing in', () => {
    expect(isPublicPath('/switched-off')).toBe(true)
  })
})

describe('every real parked feature', () => {
  it('has a unique name, a description, and at least one path or job', () => {
    for (const feature of PARKED) {
      expect(feature.name).toMatch(/^[a-z][a-z-]*$/)
      expect(feature.what.length).toBeGreaterThan(10)
      expect(feature.paths.length + feature.jobs.length).toBeGreaterThan(0)
    }
    expect(new Set(PARKED.map(f => f.name)).size).toBe(PARKED.length)
  })

  it('is off end to end, and comes back on unchanged', () => {
    walk(PARKED)
  })
})

describe('the wiring', () => {
  type Handler = (req: NextRequest & { auth: unknown }) => Response | undefined
  const signedIn = { user: { id: 'u1', role: 'ADMIN', entityId: 'e1' } }

  function proxyWith(registry: ParkedFeature[]): Handler {
    let handler: Handler | undefined
    jest.isolateModules(() => {
      jest.doMock('next-auth', () => () => ({ auth: (callback: Handler) => callback }))
      jest.doMock('@/lib/auth.config', () => ({ authConfig: {} }))
      jest.doMock('@/lib/switches-proxy', () => {
        const actual = jest.requireActual('@/lib/switches-proxy')
        return {
          ...actual,
          PARKED: registry,
          parkedResponse: (req: NextRequest) => actual.parkedResponse(req, {}, registry),
        }
      })
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- isolateModules needs a synchronous load
      handler = require('../../proxy').default as Handler
    })
    return handler!
  }

  it('the proxy refuses a parked route before anything else, even when not signed in', () => {
    const proxy = proxyWith(sample)
    for (const auth of [signedIn, null]) {
      const res = proxy(Object.assign(request('/api/sample'), { auth }))!
      expect(res.status).toBe(404)
      expect(res.headers.get('x-request-id')).toBeTruthy()
    }
    const page = proxy(Object.assign(request('/sample'), { auth: null }))!
    expect(page.headers.get('location')).toBeNull()
    expect(page.headers.get('x-middleware-rewrite')).toMatch(/\/switched-off$/)
  })

  it('the proxy leaves everything else alone', () => {
    const proxy = proxyWith(sample)
    const res = proxy(Object.assign(request('/dashboard'), { auth: signedIn }))!
    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('the menu hides parked links', () => {
    let getNavLinks: (t: 'SUPPLIER' | 'BUYER') => { href: string }[] = () => []
    jest.isolateModules(() => {
      jest.doMock('@/lib/switches', () => {
        const actual = jest.requireActual('@/lib/switches')
        const registry: ParkedFeature[] = [
          { name: 'reqs', what: 'Requests, for this test', paths: ['/requests'], jobs: [] },
        ]
        return {
          ...actual,
          visibleLinks: <T extends { href: string }>(links: T[]) => actual.visibleLinks(links, {}, registry),
        }
      })
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- isolateModules needs a synchronous load
      getNavLinks = require('@/lib/nav').getNavLinks
    })
    expect(getNavLinks('SUPPLIER').map(l => l.href)).not.toContain('/requests')
    expect(getNavLinks('SUPPLIER').map(l => l.href)).toContain('/records')
  })

  it('the Inngest handler serves only functions that are not parked', () => {
    const source = readFileSync('src/app/api/inngest/route.ts', 'utf8')
    expect(source).toMatch(/functions: servedFunctions\(\[/)
  })
})

// Which refocus item parked what. Each item adds its own line.
const PARKED_BY_ITEM: [item: string, name: string, paths: string[]][] = [
  [
    '2.3',
    'cbam',
    [
      '/cbam',
      '/cbam/case-1',
      '/api/cbam/scope-check',
      '/api/cbam/cases/c1/return',
      '/supplier/t1',
      '/api/supplier-form/t1',
      '/api/cron/cbam-handoffs',
      '/api/settings/cbam-section',
      '/api/settings/cbam-jurisdiction',
    ],
  ],
  ['2.14', 'cbam', ['/cbam-compliance']],
  ['2.11', 'confidence-learning', ['/api/cron/calibrate', '/api/cron/accuracy']],
  ['2.12', 'manual-entry', ['/api/records/manual']],
  ['2.10', 'nl-query', ['/api/query/nl']],
  ['2.9', 'scim', ['/api/workos/scim']],
  [
    '2.6',
    'benchmarks',
    [
      '/benchmarks',
      '/api/benchmarks',
      '/api/admin/benchmarks/compute',
      '/api/admin/benchmarks/dp',
      '/api/settings/benchmark-consent',
      '/api/entities/e1/benchmark-consent',
      '/institutional',
      '/api/institutional/enquiry',
    ],
  ],
  ['2.6', 'schema-inference', ['/api/admin/schema-inference']],
  [
    '2.5',
    'buyer-network',
    [
      '/requests',
      '/requests/data',
      '/inbound-requests',
      '/questionnaires/cbam',
      '/supply-chain',
      '/supply-chain/request',
      '/submit/t1',
      '/api/requests/r1/token',
      '/api/inbound-requests/i1/send',
      '/api/questionnaires/cbam/prefill',
      '/api/submit/t1',
    ],
  ],
  [
    '2.8',
    'definition-agreements',
    [
      '/api/definitions/agreements',
      '/api/definitions/agreements/a1/respond',
      '/settings/stewards',
      '/api/stewards',
    ],
  ],
  [
    '2.7',
    'assurance-portals',
    [
      '/auditor',
      '/auditor/e1',
      '/verifier/assignments',
      '/api/verifier/assignments/a1',
      '/api/admin/auditor-access',
      '/api/admin/verification-assignments',
    ],
  ],
]

// The Records page hides its query panel while natural-language query is parked.
it('the Records page switches the query panel off with the switch', () => {
  const page = readFileSync('src/app/(portal)/records/page.tsx', 'utf8')
  expect(page).toMatch(/off=\{parkedFor\('\/api\/query\/nl'\) !== null\}/)
})

describe('parked by the refocus items', () => {
  it.each(PARKED_BY_ITEM)('%s parks %s', (_, name, paths) => {
    for (const path of paths) expect(parkedFor(path, {})?.name).toBe(name)
  })
})

// What the parking items must leave on (refocus 2.9 and others).
it.each([
  ['single sign-on', ['/sso', '/api/workos/authorize', '/api/workos/callback', '/api/workos/organization']],
  ['API keys and webhooks', ['/settings/api-keys', '/api/api-keys', '/settings/webhooks', '/api/webhooks']],
  ['incoming signed webhooks', ['/api/inbound-email', '/api/alerts/sentry']],
  [
    'sharing, grants and the API',
    [
      '/shares',
      '/access',
      '/share/t1',
      '/api/shares/s1',
      '/api/grants/g1',
      '/api/grants/revoke-all',
      '/api/v1/supply-chain',
      '/api/v1/records',
    ],
  ],
  [
    'the definitions themselves',
    ['/definitions', '/api/definitions', '/api/admin/definitions', '/api/cron/escalate-flags'],
  ],
  [
    'the audit package and public verification',
    [
      '/api/audit-package/me',
      '/api/audit-package/e1',
      '/api/audit/e1',
      '/api/audit/e1/verify',
      '/api/audit/verify-public',
      '/verify-merkle',
    ],
  ],
])('keeps %s on', (_, paths) => {
  for (const path of paths) expect(parkedFor(path, {})).toBeNull()
})

// Refocus 2.6: no screen offers a benchmark that cannot be seen.
it('pages that offered benchmarks follow the switch', () => {
  // Records offers no benchmarks or trends at all since 4H.11 (owner, 25 December 2026).
  const records = readFileSync('src/app/(portal)/records/page.tsx', 'utf8')
  expect(records).not.toMatch(/BenchmarksView|view=benchmarks/)
  const settings = readFileSync('src/app/(portal)/settings/page.tsx', 'utf8')
  expect(settings).toMatch(/benchmarksOn && <BenchmarkConsentToggle/)
  // Moved off the API-keys page altogether; Settings holds it.
  expect(readFileSync('src/app/(portal)/settings/api-keys/page.tsx', 'utf8')).not.toMatch(
    /BenchmarkConsentToggle/,
  )
})

// Refocus 2.5: nothing offers the parked buyer network.
it('Uploads (since 4H.11) follows the buyer-network switch', () => {
  const upload = readFileSync('src/app/(portal)/uploads/page.tsx', 'utf8')
  expect(upload).toMatch(/parkedFor\('\/supply-chain'\) === null &&/)
  const home = readFileSync('src/lib/layer3/dashboard-data.ts', 'utf8')
  expect(home).toMatch(/const networkOn = parkedFor\('\/requests'\) === null/)
})

// Refocus 2.3: with CBAM off, no signed-in screen offers it.
it('Settings and Uploads follow the CBAM switch', () => {
  expect(readFileSync('src/app/(portal)/settings/page.tsx', 'utf8')).toMatch(/cbamSwitchedOn\(\) &&/)
  expect(readFileSync('src/lib/layer3/dashboard-data.ts', 'utf8')).toMatch(
    /const cbamOn = cbamSwitchedOn\(\)/,
  )
  expect(readFileSync('src/app/(portal)/uploads/page.tsx', 'utf8')).toMatch(/cbamOn=\{cbamSwitchedOn\(\)\}/)
})

// Refocus 2.15: every parked feature is in the register, with how to turn it back on.
it('has a row in docs/archive/README.md for every parked feature', () => {
  const register = readFileSync('docs/archive/README.md', 'utf8')
  const rows = new Set([...register.matchAll(/^\| `([a-z-]+)` \|/gm)].map(m => m[1]))
  expect([...new Set(PARKED.map(f => f.name))].filter(name => !rows.has(name))).toEqual([])
  expect([...rows].filter(name => !PARKED.some(f => f.name === name))).toEqual([])
})
