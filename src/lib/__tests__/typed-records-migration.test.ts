import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

// Refocus 4C.2: the tables for records that hold more than numbers, as the
// owner approved them on 9 December 2026 (docs/design/typed-records.md).
//
// The migration must be additive (nothing existing changes shape except one
// nullable column on DataRecord), put row-level security on every new table,
// give the Data API roles nothing, and keep every certified value tied to its
// source: a document or event that a fact points at cannot be deleted from
// under it. The database itself refuses a fact whose value does not match its
// type, so no code path can store a date in the money column.
//
// The migrations CI job applies it to an empty Postgres, diffs it against
// schema.prisma and checks row-level security on every table.

const MIGRATIONS = join(__dirname, '..', '..', '..', 'prisma', 'migrations')
const NEW_TABLES = ['Event', 'Fact', 'Party', 'Product', 'Site', 'Alias']

const dir = readdirSync(MIGRATIONS).find(d => d.endsWith('_typed_records'))
const sql = dir ? readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8').replace(/--.*$/gm, '') : ''
const statements = sql
  .split(/;\s*$/m)
  .map(s => s.trim())
  .filter(Boolean)

it('a migration creates the typed-record tables', () => {
  expect(dir).toBeDefined()
})

it('creates the six approved tables and no others', () => {
  const created = [...sql.matchAll(/CREATE TABLE "(\w+)"/g)].map(m => m[1]).sort()
  expect(created).toEqual([...NEW_TABLES].sort())
})

describe('is additive', () => {
  it('drops, renames, truncates and rewrites nothing', () => {
    expect(sql).not.toMatch(/\bDROP\b|\bRENAME\b|\bTRUNCATE\b|\bALTER COLUMN\b/i)
    expect(sql).not.toMatch(/^\s*(UPDATE|DELETE|INSERT)\b/im)
  })

  it('changes an existing table only by adding DataRecord.eventId, nullable', () => {
    const onExisting = statements.filter(
      s => /^ALTER TABLE "(\w+)"/.test(s) && !NEW_TABLES.includes(s.match(/^ALTER TABLE "(\w+)"/)![1]),
    )
    const columns = onExisting.filter(s => /ADD COLUMN/.test(s))
    expect(columns).toHaveLength(1)
    expect(columns[0]).toMatch(/^ALTER TABLE "DataRecord" ADD COLUMN\s+"eventId" TEXT$/)
    // Anything else on an existing table is the foreign key for that column.
    const rest = onExisting.filter(s => !/ADD COLUMN/.test(s))
    expect(rest).toEqual([
      expect.stringMatching(/^ALTER TABLE "DataRecord" ADD CONSTRAINT "DataRecord_eventId_fkey"/),
    ])
  })
})

describe('keeps the new tables private', () => {
  it.each(NEW_TABLES)('%s has row-level security', table => {
    expect(sql).toMatch(new RegExp(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`))
  })

  it('takes every grant on the new tables away from the Data API roles, where they exist', () => {
    expect(sql).toMatch(/pg_roles WHERE rolname = 'anon'/)
    for (const table of NEW_TABLES) {
      expect(sql).toMatch(new RegExp(`REVOKE ALL ON "${table}" FROM anon, authenticated`))
    }
    expect(sql).not.toMatch(/\bGRANT\b/)
  })
})

describe('keeps every value tied to its source', () => {
  it.each([
    'DataRecord_eventId_fkey',
    'Event_documentId_fkey',
    'Event_partyId_fkey',
    'Event_productId_fkey',
    'Event_siteId_fkey',
    'Fact_documentId_fkey',
    'Fact_eventId_fkey',
  ])('%s refuses to delete what it points at', constraint => {
    expect(sql).toMatch(new RegExp(`"${constraint}" FOREIGN KEY [^;]* ON DELETE RESTRICT`))
  })
})

describe('the database refuses a fact whose value does not match its type', () => {
  const check = statements.find(s => /CONSTRAINT "Fact_value_matches_type"/.test(s)) ?? ''

  it('has the check', () => {
    expect(check).toMatch(/CHECK/)
  })

  it.each([
    ["TEXT', 'IDENTIFIER', 'CODE", '"valueText" IS NOT NULL'],
    ['DATE', '"valueDate" IS NOT NULL'],
    ['MONEY', '"valueAmount" IS NOT NULL'],
    ['BOOLEAN', '"valueBoolean" IS NOT NULL'],
  ])('%s needs its own column', (type, needs) => {
    expect(check).toContain(`'${type}'`)
    expect(check).toContain(needs)
  })

  it('money carries a three-letter currency, and nothing else does', () => {
    expect(check).toMatch(/"currency" ~ '\^\[A-Z\]\{3\}\$'/)
    expect(check.match(/"currency" IS NULL/g)?.length).toBe(3)
  })

  it('a confidence score is between 0 and 1', () => {
    expect(sql).toMatch(/"confidenceScore" BETWEEN 0 AND 1/)
  })
})

// Found in 4C.3: a regular expression on a NULL currency is NULL, and a CHECK
// whose result is NULL passes, so money with no currency was accepted.
describe('the follow-up that makes money carry its currency', () => {
  const fix = readdirSync(MIGRATIONS).find(d => d.endsWith('_fact_money_needs_currency'))
  const fixSql = fix
    ? readFileSync(join(MIGRATIONS, fix, 'migration.sql'), 'utf8').replace(/--.*$/gm, '')
    : ''

  it('exists, and only replaces the fact value check', () => {
    expect(fix).toBeDefined()
    const statements = fixSql
      .split(/;\s*$/m)
      .map(s => s.trim())
      .filter(Boolean)
    expect(statements).toHaveLength(2)
    expect(statements[0]).toBe('ALTER TABLE "Fact" DROP CONSTRAINT "Fact_value_matches_type"')
    expect(statements[1]).toMatch(/^ALTER TABLE "Fact" ADD CONSTRAINT "Fact_value_matches_type" CHECK/)
  })

  it('requires the currency to be present, not only well formed', () => {
    expect(fixSql).toMatch(/"currency" IS NOT NULL AND "currency" ~ '\^\[A-Z\]\{3\}\$'/)
  })
})
