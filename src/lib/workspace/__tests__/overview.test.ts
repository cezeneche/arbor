// Refocus 4H.11 (owner, 25 December 2026): the Overview leads with what needs
// urgent attention, then the totals, then a few measured numbers that save the
// business time, cost or effort. Nothing on it is estimated.
import { attentionItems, compareWindows, lastThirtyDays, overviewTotals, trustShares } from '../overview'

const NOW = new Date('2026-12-25T12:00:00Z')
const day = (n: number) => new Date(NOW.getTime() - n * 86_400_000)

describe('attentionItems', () => {
  const none = {
    overdue: [],
    waiting: 0,
    duplicates: 0,
    couldNotRead: 0,
    savedWithProblem: 0,
    emailsNotTaken: 0,
  }

  it('puts overdue deadlines first, then what blocks saving, each with its own button', () => {
    expect(
      attentionItems({
        overdue: [
          {
            title: 'Answer the flag on Diesel',
            deadline: '2026-12-20T00:00:00Z',
            href: '/records?show=saved#review',
          },
        ],
        waiting: 3,
        duplicates: 1,
        couldNotRead: 2,
        savedWithProblem: 1,
        emailsNotTaken: 1,
      }),
    ).toEqual([
      {
        urgent: true,
        text: 'Overdue since 20 Dec: Answer the flag on Diesel',
        action: { label: 'Open', href: '/records?show=saved#review' },
      },
      {
        urgent: true,
        text: '2 documents could not be read',
        action: { label: 'See them', href: '/uploads?documents=open' },
      },
      {
        urgent: true,
        text: '1 saved figure has a problem',
        action: { label: 'Settle it', href: '/records?show=saved#review' },
      },
      {
        urgent: false,
        text: '1 document may be a duplicate',
        action: { label: 'Check', href: '/records?show=duplicates#review' },
      },
      {
        urgent: false,
        text: '3 documents waiting to be checked',
        action: { label: 'Check them', href: '/records#review' },
      },
      {
        urgent: false,
        text: '1 emailed file was not taken in',
        action: { label: 'See why', href: '/uploads#notices' },
      },
    ])
  })

  it('is empty when nothing needs anyone', () => {
    expect(attentionItems(none)).toEqual([])
  })
})

describe('overviewTotals', () => {
  it('counts documents stored, leaving out removed ones, and figures saved', () => {
    expect(overviewTotals({ ACCEPTED: 120, REVIEW_REQUIRED: 3, PENDING: 1, WITHDRAWN: 5 }, 1204)).toEqual({
      documentsStored: 124,
      figuresSaved: 1204,
    })
  })
})

describe('lastThirtyDays', () => {
  it('measures what was saved, what arbor read, how long it took, and what has waited longest', () => {
    const r = lastThirtyDays(
      {
        saved: [
          { uploadedAt: day(3), savedAt: day(2) }, // 1 day
          { uploadedAt: day(10), savedAt: new Date(day(10).getTime() + 2 * 3_600_000) }, // 2 hours
          { uploadedAt: day(20), savedAt: day(17) }, // 3 days
          { uploadedAt: day(40), savedAt: day(35) }, // saved before the 30 days: left out
        ],
        valuesRead: 412,
        oldestWaitingSince: day(6),
      },
      NOW,
    )
    expect(r).toEqual({
      documentsSaved: 3,
      valuesRead: 412,
      uploadToSaved: '1 day',
      oldestWaiting: '6 days',
    })
  })

  it('says hours under a day, and nothing where nothing was measured', () => {
    const r = lastThirtyDays(
      {
        saved: [{ uploadedAt: day(1), savedAt: new Date(day(1).getTime() + 3 * 3_600_000) }],
        valuesRead: 0,
        oldestWaitingSince: null,
      },
      NOW,
    )
    expect(r.uploadToSaved).toBe('3 hours')
    expect(r.oldestWaiting).toBeNull()
    expect(
      lastThirtyDays({ saved: [], valuesRead: 0, oldestWaitingSince: null }, NOW).uploadToSaved,
    ).toBeNull()
  })
})

// Owner, 25 December 2026: the Overview gives the business picture, so each
// recent number is set beside the 30 days before.
describe('compareWindows', () => {
  const now = NOW
  const saved = [
    { uploadedAt: day(3), savedAt: day(2) }, // this window: 1 day
    { uploadedAt: day(12), savedAt: day(11) }, // this window: 1 day
    { uploadedAt: day(40), savedAt: day(38) }, // the 30 days before: 2 days
  ]

  it('sets documents saved, values read and time to save beside the 30 days before', () => {
    expect(compareWindows({ saved, valuesRead: 412, valuesReadBefore: 272 }, now)).toEqual({
      documentsSaved: { now: 2, change: '+1' },
      valuesRead: { now: 412, change: '+140' },
      uploadToSaved: { now: '1 day', before: '2 days' },
    })
  })

  it('says no change, and leaves out what was not measured before', () => {
    const r = compareWindows({ saved: saved.slice(0, 1), valuesRead: 5, valuesReadBefore: 5 }, now)
    expect(r.valuesRead.change).toBe('no change')
    expect(r.documentsSaved.change).toBe('+1')
    expect(r.uploadToSaved.before).toBeNull()
  })
})

describe('trustShares', () => {
  it('gives each label its share of the saved figures, leaving out empty ones', () => {
    expect(trustShares({ A: 1100, B: 104, C: 0 })).toEqual([
      { label: 'Verified', tier: 'A', share: '91%' },
      { label: 'Declared', tier: 'B', share: '9%' },
    ])
    expect(trustShares({ A: 0, B: 0, C: 0 })).toEqual([])
  })
})
