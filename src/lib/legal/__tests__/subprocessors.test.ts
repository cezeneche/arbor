import { SUB_PROCESSORS, DPA_LAST_UPDATED } from '../subprocessors'
import { PARKED } from '@/lib/switches'

// The sub-processor appendix says what each provider does for Arbor. CBAM and
// SCIM directory sync are switched off (refocus 2.3, 2.9; owner, 8 December
// 2026), so the appendix no longer describes processing for them.
const activityOf = (name: RegExp) => SUB_PROCESSORS.find(s => name.test(s.name))!.activity

it('describes no processing for CBAM, which is switched off', () => {
  expect(PARKED.some(f => f.name === 'cbam')).toBe(true)
  for (const s of SUB_PROCESSORS) expect(s.activity).not.toMatch(/cbam/i)
})

it('lists WorkOS for single sign-on only, since SCIM provisioning is switched off', () => {
  expect(PARKED.some(f => f.name === 'scim')).toBe(true)
  expect(activityOf(/WorkOS/)).not.toMatch(/scim|directory/i)
  expect(activityOf(/WorkOS/)).toMatch(/single sign-on/i)
})

it('dates the change to the appendix', () => {
  expect(DPA_LAST_UPDATED).toBe('8 December 2026')
})
