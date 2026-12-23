// Production fell behind main by two migrations for a week (16–23 December
// 2026): Inbox and Review failed, and nothing said why. Readiness now compares
// the migrations this build was made with against those the database has.
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { MIGRATIONS, migrationsCheck } from '../migrations'

const applied = (name: string, over: Record<string, unknown> = {}) => ({
  migration_name: name,
  finished_at: new Date('2026-12-01T00:00:00Z'),
  rolled_back_at: null,
  ...over,
})

describe('MIGRATIONS', () => {
  it('lists every migration in prisma/migrations, in order (add a new one here when you add its folder)', () => {
    const folders = readdirSync(path.join(process.cwd(), 'prisma/migrations'))
      .filter(f => /^\d{14}_/.test(f))
      .sort()
    expect([...MIGRATIONS]).toEqual(folders)
  })
})

describe('migrationsCheck', () => {
  it('is ok when the database has every migration', () => {
    expect(migrationsCheck(MIGRATIONS.map(n => applied(n)))).toEqual({ ok: true })
  })

  it('names the migrations the database is missing, and what to run', () => {
    const rows = MIGRATIONS.slice(0, -2).map(n => applied(n))
    expect(migrationsCheck(rows)).toEqual({
      ok: false,
      missing: MIGRATIONS.slice(-2),
      detail:
        'The database is missing 2 migration(s) this deployment needs. From an up-to-date main, run: npm run migrate:deploy',
    })
  })

  it('counts a migration that failed part-way, or was rolled back, as missing', () => {
    const last = MIGRATIONS[MIGRATIONS.length - 1]
    const rows = [
      ...MIGRATIONS.slice(0, -1).map(n => applied(n)),
      applied(last, { finished_at: null }),
      applied(last, { rolled_back_at: new Date() }),
    ]
    expect(migrationsCheck(rows)).toMatchObject({ ok: false, missing: [last] })
  })

  it('warns, without failing, when it cannot see the migrations table', () => {
    expect(migrationsCheck([])).toEqual({
      ok: true,
      warning: 'The migrations table could not be read, so it was not compared.',
    })
    expect(migrationsCheck(null)).toEqual({
      ok: true,
      warning: 'The migrations table could not be read, so it was not compared.',
    })
  })
})
