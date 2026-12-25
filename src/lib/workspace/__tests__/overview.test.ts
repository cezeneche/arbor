// Refocus 4H.10 (owner, 25 December 2026): the first screen is an overview of
// documents and records, with one main button for what needs doing next.
import { overviewSummary } from '../overview'

const docs = (status: Record<string, number>, sameFile = 0) => ({
  byStatus: status,
  sameFileWaiting: sameFile,
})
const records = { A: 380, B: 32, C: 0 }

describe('overviewSummary', () => {
  it('counts documents and records in plain words', () => {
    const s = overviewSummary(
      docs({ ACCEPTED: 18, REVIEW_REQUIRED: 3, EXTRACTING: 1, PENDING: 1, REJECTED: 1, WITHDRAWN: 2 }, 1),
      records,
    )
    expect(s.documents).toEqual({
      added: 24,
      saved: 18,
      waiting: 3,
      sameFile: 1,
      reading: 2,
      couldNotRead: 1,
    })
    expect(s.records).toEqual({ stored: 412, verified: 380, declared: 32, estimated: 0 })
  })

  it('leads with what needs the person, and sends them to check it', () => {
    expect(overviewSummary(docs({ REVIEW_REQUIRED: 3 }), records).next).toEqual({
      headline: '3 documents need you',
      action: { label: 'Check them', href: '/documents#review' },
    })
    expect(overviewSummary(docs({ REVIEW_REQUIRED: 1 }), records).next.headline).toBe('1 document needs you')
  })

  it('with nothing waiting, sends them to upload', () => {
    expect(overviewSummary(docs({ ACCEPTED: 4, EXTRACTING: 2 }), records).next).toEqual({
      headline: 'Nothing needs you. 2 documents are being read.',
      action: { label: 'Upload documents', href: '/documents' },
    })
    expect(overviewSummary(docs({ ACCEPTED: 4 }), records).next.headline).toBe('Nothing needs you.')
  })

  it('on the first day, asks for the first documents', () => {
    expect(overviewSummary(docs({}), { A: 0, B: 0, C: 0 }).next).toEqual({
      headline: 'Nothing added yet.',
      action: { label: 'Upload your first documents', href: '/documents' },
    })
  })
})
