// Refocus 5.5: docs/api.md is what a developer builds against, so what it names
// must exist. Each check reads the doc and the code it describes.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { WEBHOOK_EVENTS } from '@/lib/webhooks/events'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8')
const doc = read('docs/api.md')
const schema = read('prisma/schema.prisma')

const enumValues = (name: string) =>
  (schema.match(new RegExp(`^enum ${name} \\{([^}]*)\\}`, 'm'))?.[1] ?? '')
    .split('\n')
    .map(l => l.trim())
    .filter(l => /^[A-Z_]+$/.test(l))

/** The rows of the table that follows a heading, as their first-column code spans. */
function parameters(heading: string): string[] {
  const at = doc.indexOf(heading)
  expect(at).toBeGreaterThan(-1)
  const section = doc.slice(at).split('\n### ')[0]
  return section
    .split('\n')
    .filter(l => l.startsWith('| `'))
    .flatMap(l => [...l.split('|')[1].matchAll(/`([a-zA-Z]+)(?:=[a-z]+)?`/g)].map(m => m[1]))
}

/** The query parameters a route reads, by searchParams or by its query schema. */
function routeParameters(route: string): string[] {
  const src = read(route)
  const fromGets = [...src.matchAll(/searchParams\.get\('([a-zA-Z]+)'\)/g)].map(m => m[1])
  const querySchema = src.match(/const querySchema = z\.object\(\{([\s\S]*?)\n\}\)/)?.[1] ?? ''
  const fromSchema = [...querySchema.matchAll(/^\s+([a-zA-Z]+):/gm)].map(m => m[1])
  return [...new Set([...fromGets, ...fromSchema])].sort()
}

describe('docs/api.md', () => {
  it('lists exactly the domains a figure can have', () => {
    const listed = doc.match(/\| `domain` \| ([^\n]*)\|/)?.[1] ?? ''
    expect([...listed.matchAll(/`([A-Z_]+)`/g)].map(m => m[1]).sort()).toEqual(
      enumValues('DataDomain').sort(),
    )
  })

  it('names only event kinds that exist', () => {
    const kinds = [...doc.matchAll(/"kind":\s*"([A-Z_]+)"/g)].map(m => m[1])
    expect(kinds.length).toBeGreaterThan(0)
    for (const k of kinds) expect(enumValues('EventKind')).toContain(k)
  })

  it('gives GET /api/v1/records exactly the parameters the route reads', () => {
    expect([...new Set(parameters('### `GET /api/v1/records`'))].sort()).toEqual(
      routeParameters('src/app/api/v1/records/route.ts'),
    )
  })

  it("gives a supplier's records exactly the parameters the route reads", () => {
    expect([...new Set(parameters('### `GET /api/v1/supply-chain/{supplierId}/records`'))].sort()).toEqual(
      routeParameters('src/app/api/v1/supply-chain/[supplierId]/records/route.ts'),
    )
  })

  it('lists exactly the webhook events a subscription can ask for', () => {
    const section = doc.slice(doc.indexOf('## Webhooks'))
    const listed = [...section.matchAll(/^- `([a-z_.]+)`$/gm)].map(m => m[1]).sort()
    expect(listed).toEqual(WEBHOOK_EVENTS.map(e => e.event).sort())
  })

  it('names the idempotency key as the ingest route reads it', () => {
    const src = read('src/app/api/v1/ingest/route.ts')
    const named = [...doc.matchAll(/`(idempotencyKey|Idempotency-Key)`/g)].map(m => m[1])
    expect(named.length).toBeGreaterThan(0)
    for (const n of named) expect(src).toContain(n)
  })

  it('states the folder rule the documents route enforces, and its status', () => {
    const src = read('src/app/api/v1/documents/route.ts')
    expect(src).toContain("'FORBIDDEN', 403")
    const section = doc.slice(doc.indexOf('### `POST /api/v1/documents`')).split('\n## ')[0]
    expect(section).toMatch(/your organisation's (own )?folder/)
    expect(section).toContain('`403`')
  })
})
