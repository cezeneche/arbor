/** @jest-environment jsdom */
// Refocus 4E.10: a reading made by an older reader can be read again, from the
// review page, without a second upload.
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn() }) }))

import { ReadAgain } from '../ReadAgain'

const fetchMock = jest.fn()
beforeEach(() => {
  jest.clearAllMocks()
  global.fetch = fetchMock as unknown as typeof fetch
})

test('asks the server to read it again, then shows the new reading', async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ reading: true }) })
  const user = userEvent.setup()
  render(<ReadAgain documentId="doc-1" />)
  expect(screen.getByText(/arbor reads more than it did when this was uploaded/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /read it again/i }))
  expect(fetchMock).toHaveBeenCalledWith('/api/documents/doc-1/read-again', { method: 'POST' })
  expect(refresh).toHaveBeenCalled()
})

test('says why when it cannot', async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    json: async () => ({ error: 'It is being read. Try again in a moment.' }),
  })
  const user = userEvent.setup()
  render(<ReadAgain documentId="doc-1" />)
  await user.click(screen.getByRole('button', { name: /read it again/i }))
  expect(await screen.findByText(/it is being read/i)).toBeInTheDocument()
  expect(refresh).not.toHaveBeenCalled()
})
