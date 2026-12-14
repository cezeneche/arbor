// Refocus 4H: one workspace for every role, previewed first (O7). The menu is
// the same for every role: Inbox, Review, Data, Export, Settings; operators keep
// Enquiries and Matches.
import { workspaceLinks, workspaceLinkActive, WORKSPACE_COOKIE, workspaceOn } from '../workspace'
import { journeyOf } from '../journey'

describe('the menu', () => {
  it('is the same for a supplier and a buyer', () => {
    expect(workspaceLinks({ isPlatformAdmin: false }).map(l => l.label)).toEqual([
      'Inbox',
      'Review',
      'Data',
      'Export',
      'Settings',
    ])
  })

  it('operators keep Enquiries and Matches, before Settings', () => {
    expect(workspaceLinks({ isPlatformAdmin: true }).map(l => l.label)).toEqual([
      'Inbox',
      'Review',
      'Data',
      'Export',
      'Enquiries',
      'Matches',
      'Settings',
    ])
  })

  it('marks the right place active, old addresses included', () => {
    const links = workspaceLinks({ isPlatformAdmin: false })
    const active = (path: string) => links.find(l => workspaceLinkActive(l, path))?.label
    expect(active('/inbox')).toBe('Inbox')
    expect(active('/upload')).toBe('Inbox')
    expect(active('/upload/doc-1/review')).toBe('Review')
    expect(active('/upload/doc-1/source')).toBe('Review')
    expect(active('/records')).toBe('Data')
    expect(active('/shares')).toBe('Export')
    expect(active('/settings/api-keys')).toBe('Export')
    expect(active('/settings')).toBe('Settings')
  })

  it('is on only for whoever turned the preview on', () => {
    expect(workspaceOn(undefined)).toBe(false)
    expect(workspaceOn('on')).toBe(true)
    expect(WORKSPACE_COOKIE).toBe('arbor_workspace_preview')
  })
})

describe('a file followed from arrival to saved', () => {
  const at = (d: string) => new Date(`2026-12-14T${d}:00Z`)

  it('arrived and waiting to be read', () => {
    expect(
      journeyOf({ status: 'PENDING', submittedAt: at('09:00'), job: null, savedAt: null }),
    ).toMatchObject({
      stage: 'arrived',
      sentence: 'Arrived. Waiting to be read.',
      steps: [
        { label: 'Arrived', at: at('09:00') },
        { label: 'Read', at: null },
        { label: 'Checked and saved', at: null },
      ],
    })
  })

  it('being read', () => {
    expect(
      journeyOf({
        status: 'EXTRACTING',
        submittedAt: at('09:00'),
        job: { status: 'RUNNING', completedAt: null },
        savedAt: null,
      }).stage,
    ).toBe('reading')
  })

  it('read, and waiting for a person', () => {
    const j = journeyOf({
      status: 'REVIEW_REQUIRED',
      submittedAt: at('09:00'),
      job: { status: 'COMPLETE', completedAt: at('09:01') },
      savedAt: null,
    })
    expect(j).toMatchObject({ stage: 'needs_you', sentence: 'Read. Waiting for you to check it.' })
    expect(j.steps[1]).toEqual({ label: 'Read', at: at('09:01') })
  })

  it('could not be read', () => {
    expect(
      journeyOf({
        status: 'REVIEW_REQUIRED',
        submittedAt: at('09:00'),
        job: { status: 'FAILED', completedAt: at('09:01') },
        savedAt: null,
      }),
    ).toMatchObject({
      stage: 'could_not_read',
      sentence: 'Could not be read. Type the figures in, or upload a clearer copy.',
    })
    expect(journeyOf({ status: 'REJECTED', submittedAt: at('09:00'), job: null, savedAt: null }).stage).toBe(
      'could_not_read',
    )
  })

  it('saved, with when', () => {
    const j = journeyOf({
      status: 'ACCEPTED',
      submittedAt: at('09:00'),
      job: { status: 'COMPLETE', completedAt: at('09:01') },
      savedAt: at('09:30'),
    })
    expect(j).toMatchObject({ stage: 'saved', sentence: 'Checked and saved.' })
    expect(j.steps[2]).toEqual({ label: 'Checked and saved', at: at('09:30') })
  })

  it('removed', () => {
    expect(journeyOf({ status: 'WITHDRAWN', submittedAt: at('09:00'), job: null, savedAt: null }).stage).toBe(
      'removed',
    )
  })
})
