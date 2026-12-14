import { readFileSync } from 'node:fs'
import { ownRecordsWhere } from '../own-records'

// Refocus 4A.2: the Records screen and its download use one set of filters, and
// both are always the signed-in organisation's own active records.
describe('ownRecordsWhere', () => {
  it('is always the organisation and its active records', () => {
    expect(ownRecordsWhere('e1', {})).toMatchObject({ entityId: 'e1', isActive: true })
  })

  it('applies a known domain and tier, and ignores ones it does not know', () => {
    expect(ownRecordsWhere('e1', { domain: 'ENERGY', tier: 'A' })).toMatchObject({
      domain: 'ENERGY',
      trustTier: 'A',
    })
    const loose = ownRecordsWhere('e1', { domain: 'NOT_A_DOMAIN', tier: 'Z' })
    expect(loose).not.toHaveProperty('domain')
    expect(loose).not.toHaveProperty('trustTier')
  })

  it('reads a period only from whole days', () => {
    expect(JSON.stringify(ownRecordsWhere('e1', { from: '2026-01-01', to: '2026-03-31' }))).toContain(
      '2026-01-01',
    )
    expect(JSON.stringify(ownRecordsWhere('e1', { from: 'yesterday' }))).not.toContain('yesterday')
  })
})

it('is what the Records screen filters with, and its download link carries the same filters', () => {
  const page = readFileSync('src/app/(portal)/records/page.tsx', 'utf8')
  expect(page).toMatch(/const where = ownRecordsWhere\(\s*entityId,/)
  expect(page).toMatch(/href=\{`\/api\/records\/export\?\$\{downloadQuery\}`\}/)
})
