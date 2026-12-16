// Refocus 4B.5: the table of confirmed column mappings. Additive, private,
// with row-level security, and nothing granted to the Data API roles.
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const MIGRATIONS = join(__dirname, '..', '..', '..', 'prisma', 'migrations')
const dir = readdirSync(MIGRATIONS).find(d => d.endsWith('_layout_mapping'))
const sql = dir ? readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8').replace(/--.*$/gm, '') : ''

it('exists', () => expect(dir).toBeDefined())

it('creates one table and changes nothing that exists', () => {
  expect([...sql.matchAll(/CREATE TABLE "(\w+)"/g)].map(m => m[1])).toEqual(['LayoutMapping'])
  expect(sql).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER COLUMN\b|ADD COLUMN/i)
  expect(sql).not.toMatch(/^\s*(UPDATE|DELETE|INSERT)\b/im)
})

it('keeps the table private', () => {
  expect(sql).toMatch(/ALTER TABLE "LayoutMapping" ENABLE ROW LEVEL SECURITY/)
  expect(sql).toMatch(/REVOKE ALL ON "LayoutMapping" FROM anon, authenticated/)
  expect(sql).not.toMatch(/\bGRANT\b/)
})
