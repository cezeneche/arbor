/**
 * Settings → Logs & access. The Access page is where a supplier sees which
 * buyers can read which records, and revokes that access (PRD §21.1: revocable
 * at any time). Its link used to be shown to buyers only, so a supplier could
 * reach it only by typing its address.
 */
import { logsAndAccessLinks } from '../settings-links'

describe('logsAndAccessLinks', () => {
  it('gives a supplier the way to review and revoke access', () => {
    const access = logsAndAccessLinks('SUPPLIER').find(l => l.href === '/access')
    expect(access).toBeDefined()
    expect(access!.desc).toMatch(/buyers can see/i)
  })

  it('gives a buyer the same, since a buyer can share its own records too', () => {
    expect(logsAndAccessLinks('BUYER').map(l => l.href)).toContain('/access')
  })

  it('names the history "Audit log" for buyers and "Activity" for suppliers', () => {
    expect(logsAndAccessLinks('BUYER').find(l => l.href === '/activity')!.label).toBe('Audit log')
    expect(logsAndAccessLinks('SUPPLIER').find(l => l.href === '/activity')!.label).toBe('Activity')
  })

  // Refocus 2.8: the steward screen is parked, so Settings does not link to it.
  it('leaves out the parked steward screen', () => {
    expect(logsAndAccessLinks('SUPPLIER').map(l => l.href)).not.toContain('/settings/stewards')
    expect(logsAndAccessLinks('BUYER').map(l => l.href)).not.toContain('/settings/stewards')
  })
})
