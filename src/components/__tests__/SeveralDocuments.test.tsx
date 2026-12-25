/** @jest-environment jsdom */
// Refocus 4E.11: a file that seems to hold several documents is asked about on
// review: it is one, or it is removed to be uploaded as separate files.
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const refresh = jest.fn()
const push = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }))

import { SeveralDocuments } from '../SeveralDocuments'

const fetchMock = jest.fn()
const parts = [
  { from: 1, to: 2 },
  { from: 3, to: 3 },
]
beforeEach(() => {
  jest.clearAllMocks()
  global.fetch = fetchMock as unknown as typeof fetch
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
})

test('names the parts by page', () => {
  render(<SeveralDocuments documentId="doc-1" parts={parts} />)
  expect(screen.getByText(/seems to hold 2 documents: pages 1–2 and page 3/i)).toBeInTheDocument()
})

test('"It is one document" is kept, then the page reloads', async () => {
  const user = userEvent.setup()
  render(<SeveralDocuments documentId="doc-1" parts={parts} />)
  await user.click(screen.getByRole('button', { name: /it is one document/i }))
  expect(fetchMock).toHaveBeenCalledWith('/api/documents/doc-1/one-document', { method: 'POST' })
  expect(refresh).toHaveBeenCalled()
})

test('removing it goes back to Documents, to send each on its own', async () => {
  const user = userEvent.setup()
  render(<SeveralDocuments documentId="doc-1" parts={parts} />)
  await user.click(screen.getByRole('button', { name: /remove this file/i }))
  expect(fetchMock).toHaveBeenCalledWith('/api/documents/doc-1', { method: 'DELETE' })
  expect(push).toHaveBeenCalledWith('/documents')
})
