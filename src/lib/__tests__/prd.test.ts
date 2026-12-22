// Refocus 5.3: docs/PRD.md describes the product as it is. These checks keep
// the parts of it that the code can check from drifting.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PARKED } from '@/lib/switches'
import { MARKETING_PLANS } from '@/lib/marketing/plans'

const prd = readFileSync(path.join(process.cwd(), 'docs/PRD.md'), 'utf8')
const changeLog = prd.slice(prd.indexOf('## Change log'))
const latest = changeLog.split(/\n\*\*1\.\d/)[1] ?? ''

describe('docs/PRD.md', () => {
  it('is the version its header and footer say', () => {
    const version = prd.match(/^\*\*Version:\*\* (\S+)/m)?.[1]
    expect(prd).toContain(`**Document version:** ${version}`)
    expect(changeLog).toContain(`**${version} (`)
  })

  it.each(PARKED.map(p => p.name))(
    'names the parked feature `%s`, with its reason, in the latest change log',
    name => {
      const line = latest.split('\n').find(l => l.includes(`\`${name}\``))
      expect(line).toBeDefined()
      // A reason follows the label: "**Label** (`name`; …): reason."
      expect(line!.split('):')[1]?.trim().length ?? 0).toBeGreaterThan(20)
    },
  )

  it('names no parked feature the code does not have', () => {
    const named = [...latest.matchAll(/^\s+- \*\*[^*]+\*\* \(`([a-z-]+)`/gm)].map(m => m[1]).sort()
    expect(named).toEqual(PARKED.map(p => p.name).sort())
  })

  it('states the plan prices the pricing page shows', () => {
    for (const plan of [...MARKETING_PLANS.supplier, ...MARKETING_PLANS.buyer]) {
      if (plan.price === 'Free') continue
      expect(prd).toContain(`${plan.name} (`)
      expect(prd).toContain(`${plan.price}/month`)
    }
  })
})

describe('CLAUDE.md', () => {
  const claude = readFileSync(path.join(process.cwd(), 'CLAUDE.md'), 'utf8')

  it('sends a new session to the PRD version that exists', () => {
    const version = prd.match(/^\*\*Version:\*\* (\S+)/m)?.[1]
    const named = claude.match(/`docs\/PRD\.md` \(v([\d.]+)/)?.[1]
    expect(named).toBe(version)
  })

  it('does not say CBAM is still being switched off', () => {
    expect(claude).not.toMatch(/being switched off/)
  })
})
