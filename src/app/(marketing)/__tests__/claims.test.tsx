/** @jest-environment jsdom */
// Refocus 5.8: each claim on Home, How it works and Pricing has a passing test
// behind it. The register is src/lib/marketing/claims.ts; this test holds the
// pages to it, and proves the claims the register sends here ("this file").
import React from 'react'
import { render } from '@testing-library/react'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { CLAIMS, NOT_CLAIMS, type Page } from '@/lib/marketing/claims'
import { DOCUMENT_MAX_BYTES, documentTypeSchema } from '@/lib/constants'
import { readingCopy } from '@/lib/marketing/reading'
import { NUMERIC_FIELDS } from '@/lib/review/review-policy'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'

jest.mock('@/components/marketing/RecordExample', () => ({ RecordExample: () => null }))
import HomePage from '../page'
import HowItWorksPage from '../how-it-works/page'
import PricingPage from '../pricing/page'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8')
const PAGES: Record<Page, () => React.ReactElement> = {
  home: () => <HomePage />,
  'how-it-works': () => <HowItWorksPage />,
  pricing: () => <PricingPage />,
}

/** Every sentence of the page's running text: paragraphs, list items and definitions. */
function sentencesOf(page: Page): string[] {
  const { container, unmount } = render(PAGES[page]())
  const out: string[] = []
  container.querySelectorAll('p, li, dd').forEach(el => {
    if (el.querySelector('p, li, dd')) return
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
    out.push(...text.split(/(?<=[.!?])\s+(?=[A-Z]|arbor\b)/).filter(Boolean))
  })
  unmount()
  return out
}

const registered = (page: Page) =>
  [...CLAIMS, ...NOT_CLAIMS].filter(c => c.pages.includes(page)).map(c => c.says)

function filesUnder(dir: string, test: (f: string) => boolean): string[] {
  const out: string[] = []
  for (const name of readdirSync(path.join(ROOT, dir))) {
    const rel = path.join(dir, name)
    if (statSync(path.join(ROOT, rel)).isDirectory()) {
      if (name !== 'node_modules' && name !== '__tests__' && name !== '__dbtests__')
        out.push(...filesUnder(rel, test))
    } else if (test(rel)) out.push(rel)
  }
  return out
}

describe('the claims register', () => {
  it.each(Object.keys(PAGES) as Page[])(
    '%s: every sentence is a registered claim or registered as not one',
    page => {
      const known = new Set(registered(page))
      // A sentence registered whole, or as a run of whole sentences ("Current. Read from…").
      const unregistered = sentencesOf(page).filter(
        s => !known.has(s) && ![...known].some(k => k.split(/(?<=[.!?])\s+(?=[A-Z]|arbor\b)/).includes(s)),
      )
      expect(unregistered).toEqual([])
    },
  )

  it.each(Object.keys(PAGES) as Page[])('%s: everything registered is on the page', page => {
    const text = sentencesOf(page).join(' ')
    expect(registered(page).filter(s => !text.includes(s))).toEqual([])
  })

  it('every claim has a backing test, and each one exists', () => {
    const missing: string[] = []
    for (const claim of CLAIMS) {
      expect(claim.backedBy.length).toBeGreaterThan(0)
      for (const { file, test } of claim.backedBy) {
        const src = read(file)
        // A test title, or a row of an it.each table (its first cell fills the title).
        const titled = new RegExp(
          `(it|test|describe)(\\.each\\([^)]*\\))?\\(\\s*['"\`][^'"\`]*${escape(test)}`,
        )
        const row = new RegExp(`\\[\\s*['"\`]${escape(test)}`)
        if (!titled.test(src) && !row.test(src))
          missing.push(`${file}: "${test}" (for "${claim.says.slice(0, 50)}…")`)
      }
    }
    expect(missing).toEqual([])
  })

  it('names no CBAM page or CBAM work while CBAM is off', () => {
    for (const page of Object.keys(PAGES) as Page[]) {
      const { container, unmount } = render(PAGES[page]())
      expect(container.textContent).not.toMatch(/CBAM|carbon border/i)
      expect(container.querySelector('a[href*="cbam"]')).toBeNull()
      unmount()
    }
  })
})

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ── claims proved here ─────────────────────────────────────────────────────

describe('claims proved here', () => {
  it('nothing is stored before a person checks it', () => {
    // The free test set runs every document through reading with nobody
    // there; CI fails it if anything was saved (scripts/ci/messy-floor.mjs).
    const floor = JSON.parse(read('eval/arbor_messy/floor.json'))
    expect(floor.savedWithoutPerson).toBe(0)
    // And the reading job itself reaches no writer.
    const job = read('src/inngest/functions/extract-document.ts')
    for (const writer of ['record-writer', 'typed-writer', 'sheet-save', 'confirm/write', 'parties/write'])
      expect(job).not.toContain(writer)
  })

  it('no request can choose a label', () => {
    // Every request body schema in the API, checked for a trust tier. Filters
    // (querySchema) may name one; nothing a request sends may set one.
    const choosing: string[] = []
    for (const file of filesUnder('src/app/api', f => f.endsWith('route.ts'))) {
      for (const m of read(file).matchAll(/const (\w+) = z\.object\(\{([\s\S]*?)\n\}\)/g)) {
        if (m[1] === 'querySchema') continue
        if (/\b(trustTier|tier)\s*:/.test(m[2])) choosing.push(`${file}: ${m[1]}`)
      }
    }
    expect(choosing).toEqual([])
  })

  it('a label is never changed in place', () => {
    // Corrections supersede; no update anywhere touches a stored tier.
    const changing: string[] = []
    for (const file of filesUnder('src', f => /\.tsx?$/.test(f))) {
      const src = read(file)
      // A one-line call, or one whose closing brace starts a line.
      for (const m of src.matchAll(
        /\.(dataRecord|fact|event)\.update(Many)?\((\{[^\n]*\}\)|\{[\s\S]*?\n\s*\}\))/g,
      ))
        if (/trustTier/.test(m[3])) changing.push(file)
    }
    expect(changing).toEqual([])
  })

  it('the document kinds the pages name can be uploaded', () => {
    for (const kind of [
      'ELECTRICITY_BILL',
      'GAS_BILL',
      'SUPPLIER_INVOICE',
      'FREIGHT_INVOICE',
      'PRODUCTION_LOG',
    ])
      expect(documentTypeSchema.safeParse(kind).success).toBe(true)
  })

  it('the eight headings are the eight domains', () => {
    const domains = read('prisma/schema.prisma')
      .match(/^enum DataDomain \{([^}]*)\}/m)![1]
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
    const { container, unmount } = render(<HomePage />)
    const headings = [...container.querySelectorAll('.mk-domain-row strong')].map(e => e.textContent)
    unmount()
    expect(headings).toHaveLength(8)
    expect(headings.map(h => h!.toUpperCase().replace(/ /g, '_')).sort()).toEqual([...domains].sort())
  })

  it('no screen asks a person for a domain', () => {
    // Only the developer API takes a domain; the screens file figures by the
    // field they were read for.
    const screens = [
      ...filesUnder('src/app', f => /\.tsx$/.test(f)),
      ...filesUnder('src/components', f => /\.tsx$/.test(f)),
    ]
    expect(screens.filter(f => read(f).includes('/api/records/manual'))).toEqual([])
  })

  it('the upload limit is 50 MB', () => {
    expect(DOCUMENT_MAX_BYTES).toBe(50 * 1024 * 1024)
    expect(readingCopy(false).upload).toContain('up to 50 MB')
    expect(readingCopy(true).upload).toContain('up to 50 MB')
  })

  it('answering a customer, by sharing records, is never capped', () => {
    // Data requests and their answer form are parked (refocus 2.5, the
    // buyer-network switch), so today a supplier answers a customer by sharing
    // records: a share link or an access grant. Neither touches a plan limit.
    const routes = [
      ...filesUnder('src/app/api/shares', f => f.endsWith('route.ts')),
      ...filesUnder('src/app/api/grants', f => f.endsWith('route.ts')),
    ]
    expect(routes.length).toBeGreaterThan(0)
    for (const route of routes)
      expect(read(route)).not.toMatch(/plan-guard|plan-limits|assertRecordCapacity|assertUploadAllowed/)
  })

  it('an electricity bill gives one figure, a gas bill can give two', () => {
    const figures = (type: string) =>
      (DOCUMENT_FIELD_DEFINITIONS[type] ?? []).map(d => d.name).filter(n => NUMERIC_FIELDS.has(n))
    expect(figures('ELECTRICITY_BILL')).toEqual(['total_consumption_kwh'])
    expect(figures('GAS_BILL')).toEqual(
      expect.arrayContaining(['total_consumption_kwh', 'total_consumption_m3']),
    )
  })
})
