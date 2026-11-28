/** @jest-environment jsdom */
/**
 * The "Reading your document" wait.
 *
 * It used to give up after 2 minutes and say the document "may be unsupported or
 * unreadable. Try uploading it again", while extraction is allowed up to 4
 * minutes. A slow, healthy document was called broken and the user was invited
 * to upload a duplicate. Only a document the server marks FAILED is a failure.
 */
import React from 'react'
import { render, screen, act } from '@testing-library/react'
import '@testing-library/jest-dom'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn() }) }))

import { ExtractionPoller, EXPECTED_READ_MS } from '../ExtractionPoller'

const status = (s: string) => ({ ok: true, json: async () => ({ status: s }) }) as Response

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  jest.useFakeTimers()
  refresh.mockClear()
})
afterEach(() => jest.useRealTimers())

test('waits at least as long as extraction is allowed to take', () => {
  // Extraction calls may run 240 s (src/lib/ai/anthropic-client.ts, worstCaseMs('extraction')).
  expect(EXPECTED_READ_MS).toBeGreaterThanOrEqual(240_000)
})

test('a slow document is "taking longer", never "unreadable"', async () => {
  global.fetch = jest.fn(async () => status('EXTRACTING'))
  render(<ExtractionPoller documentId="doc-1" />)

  await advance(EXPECTED_READ_MS + 10_000)

  expect(screen.getByText(/taking longer than usual/i)).toBeInTheDocument()
  expect(screen.queryByText(/unreadable/i)).not.toBeInTheDocument()
  expect(screen.queryByText(/uploading it again/i)).not.toBeInTheDocument()

  // and it keeps checking, so the page still updates when the reading finishes
  ;(global.fetch as jest.Mock).mockImplementation(async () => status('REVIEW_REQUIRED'))
  await advance(60_000)
  expect(refresh).toHaveBeenCalled()
})

test('a document the server marks FAILED is reported as failed', async () => {
  global.fetch = jest.fn(async () => status('FAILED'))
  render(<ExtractionPoller documentId="doc-1" />)
  await advance(5_000)
  expect(screen.getByText(/could not be read/i)).toBeInTheDocument()
})
