// Config for the messy-data audit only. Own config so `npm test` never runs it:
// the pipeline run calls the live model.
import type { Config } from 'jest'

const config: Config = {
  rootDir: '../..',
  testEnvironment: 'node',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testMatch: ['<rootDir>/eval/arbor_messy/**/*.audit.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react-jsx', strict: false, rootDir: '.' }, diagnostics: false }],
    '^.+\\.js$': ['ts-jest', { tsconfig: { jsx: 'react-jsx', strict: false, rootDir: '.' }, diagnostics: false }],
  },
  transformIgnorePatterns: ['/node_modules/(?!(otplib|@otplib|@scure|@noble)/)'],
  testTimeout: 1_800_000,
  maxWorkers: 1,
}
export default config
