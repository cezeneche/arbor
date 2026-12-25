// Refocus 4H.6: every link in every past email still arrives somewhere right.
// The addresses are read from the email code itself, so a new link is checked
// the day it is added; old ones are listed from earlier versions of the emails.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { HOME, newAddressFor } from '../workspace'
import { parkedFor } from '@/lib/switches'

const APP = join(process.cwd(), 'src/app')

/** Whether a portal (or other) page answers this path. */
function pageExists(path: string): boolean {
  const segments = path.split(/[?#]/)[0].split('/').filter(Boolean)
  const groups = ['', '(portal)', '(auth)', '(marketing)', '(auditor)', '(verifier)']
  const tryDir = (dir: string, rest: string[]): boolean => {
    if (rest.length === 0) return existsSync(join(dir, 'page.tsx'))
    const [head, ...tail] = rest
    if (existsSync(join(dir, head)) && tryDir(join(dir, head), tail)) return true
    // A dynamic segment, such as [id].
    try {
      return readdirSync(dir).some(d => /^\[[^.\]]+\]$/.test(d) && tryDir(join(dir, d), tail))
    } catch {
      return false
    }
  }
  return groups.some(g => tryDir(g ? join(APP, g) : APP, segments))
}

/** Where a link lands: through a redirect, a parked notice, or its own page. */
function lands(path: string): string {
  const moved = newAddressFor(path.split('?')[0], new URLSearchParams(path.split('?')[1] ?? ''))
  return moved ?? path
}

const FROM_EMAIL_CODE = [
  ...readFileSync(join(process.cwd(), 'src/lib/notifications.ts'), 'utf8').matchAll(
    /\$\{appUrl\}(\/[a-z0-9/_-]*)/g,
  ),
].map(m => m[1].replace(/\/$/, '/doc-1/review'))

// Links sent in emails before the new workspace (refocus 4H.6).
const PAST = [
  '/overview',
  '/documents',
  '/inbox',
  '/review',
  '/data',
  '/dashboard',
  '/upload',
  '/upload/doc-1/review',
  '/records',
  '/review',
  '/definitions',
  '/supply-chain',
  '/documents',
]

it('every link the emails send, and every link they ever sent, arrives somewhere right', () => {
  const wrong: string[] = []
  for (const link of new Set([...FROM_EMAIL_CODE, ...PAST])) {
    const to = lands(link)
    const ok = pageExists(to) || parkedFor(to.split(/[?#]/)[0]) !== null
    if (!ok) wrong.push(`${link} -> ${to}`)
  }
  expect(wrong).toEqual([])
})

it('every old address goes to its new place, keeping what it was showing (4H.6, 4H.10, 4H.11)', () => {
  const to = (path: string, qs = '') => newAddressFor(path, new URLSearchParams(qs))
  expect(HOME).toBe('/overview')
  expect(to('/inbox')).toBe('/overview')
  expect(to('/inbox', 'documents=open&page=3')).toBe('/uploads?documents=open&page=3')
  expect(to('/inbox', 'type=GAS_BILL')).toBe('/uploads?type=GAS_BILL')
  expect(to('/review')).toBe('/records#review')
  expect(to('/documents')).toBe('/uploads')
  expect(to('/documents', 'documents=open&page=2')).toBe('/uploads?documents=open&page=2')
  expect(to('/documents', 'show=duplicates')).toBe('/records?show=duplicates#review')
  expect(to('/data')).toBe('/records')
  expect(to('/data', 'q=borusan')).toBe('/records?q=borusan')
  expect(to('/dashboard')).toBe('/overview')
  expect(to('/dashboard', 'q=borusan')).toBe('/records?q=borusan')
  expect(to('/upload', 'type=GAS_BILL')).toBe('/uploads?type=GAS_BILL')
  expect(to('/upload', 'documents=open&page=3')).toBe('/uploads?documents=open&page=3')
})

it('pages that live on inside the new sections are not moved', () => {
  for (const p of [
    '/overview',
    '/uploads',
    '/records',
    '/upload/doc-1/review',
    '/shares',
    '/access',
    '/definitions',
    '/export',
  ]) {
    expect(newAddressFor(p, new URLSearchParams())).toBeNull()
  }
})

it('the emails link to the new home', () => {
  for (const old of ['/dashboard', '/upload', '/inbox', '/review', '/data', '/documents'])
    expect(FROM_EMAIL_CODE).not.toContain(old)
})
