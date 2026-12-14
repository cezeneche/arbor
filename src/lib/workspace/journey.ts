// A file followed from arrival to saved, in one line (refocus 4H.1). Pure.
export type JourneyStage = 'arrived' | 'reading' | 'needs_you' | 'could_not_read' | 'saved' | 'removed'

export interface JourneyInput {
  status: 'PENDING' | 'EXTRACTING' | 'REVIEW_REQUIRED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN'
  submittedAt: Date
  /** The latest reading, if one began. */
  job: { status: string; completedAt: Date | null } | null
  /** When its records were saved, if they were. */
  savedAt: Date | null
}

export interface Journey {
  stage: JourneyStage
  sentence: string
  steps: { label: 'Arrived' | 'Read' | 'Checked and saved'; at: Date | null }[]
}

const SENTENCE: Record<JourneyStage, string> = {
  arrived: 'Arrived. Waiting to be read.',
  reading: 'Being read.',
  needs_you: 'Read. Waiting for you to check it.',
  could_not_read: 'Could not be read. Type the figures in, or upload a clearer copy.',
  saved: 'Checked and saved.',
  removed: 'Removed.',
}

export function journeyOf(d: JourneyInput): Journey {
  const readAt = d.job?.status === 'COMPLETE' ? d.job.completedAt : null
  const stage: JourneyStage =
    d.status === 'WITHDRAWN'
      ? 'removed'
      : d.status === 'ACCEPTED'
        ? 'saved'
        : d.status === 'REJECTED' || d.job?.status === 'FAILED'
          ? 'could_not_read'
          : d.status === 'EXTRACTING'
            ? 'reading'
            : d.status === 'PENDING'
              ? 'arrived'
              : 'needs_you'
  return {
    stage,
    sentence: SENTENCE[stage],
    steps: [
      { label: 'Arrived', at: d.submittedAt },
      { label: 'Read', at: readAt },
      { label: 'Checked and saved', at: stage === 'saved' ? d.savedAt : null },
    ],
  }
}
