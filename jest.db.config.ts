import type { Config } from 'jest'

// Tests that need a real Postgres: only a real transaction can prove that a
// failed write leaves nothing behind. Run by the `migrations` CI job, after
// every migration is applied to an empty database:
//
//   DATABASE_URL=postgresql://…  npx jest -c jest.db.config.ts
//
// They are not part of `npm test`, which has no database. Same transform and
// paths as jest.config.ts.
const config: Config = {
  testEnvironment: 'node',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: ['**/__dbtests__/**/*.dbtest.ts'],
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/nucleos/'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { strict: true, rootDir: '.' } }],
  },
  testTimeout: 60_000,
  // One file at a time: parallel files contend for the small connection pool
  // (DB_POOL_MAX) and time out transactions, which is noise, not a finding.
  maxWorkers: 1,
}

export default config
