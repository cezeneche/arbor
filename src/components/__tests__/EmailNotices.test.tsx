/** @jest-environment jsdom */
// Refocus 4E.12: what an email brought and arbor did not take in is shown on the
// Uploads page, by name and reason, until put away.
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { EmailNotices } from '../EmailNotices'

const fetchMock = jest.fn()
beforeEach(() => {
  jest.clearAllMocks()
  global.fetch = fetchMock as unknown as typeof fetch
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
})

const notice = {
  id: 'n-1',
  createdAt: '2026-12-14T09:00:00.000Z',
  fromEmail: 'despatch@borusan.example',
  subject: 'shipment 88402',
  accepted: 1,
  leftOut: [{ name: 'setup.exe', reason: 'This is a program, not a document.' }],
}

test('names each file left out and why, and the email it came in', () => {
  render(<EmailNotices notices={[notice]} />)
  expect(screen.getByText(/an email from despatch@borusan.example on 14 Dec 2026/i)).toBeInTheDocument()
  expect(screen.getByText('setup.exe')).toBeInTheDocument()
  expect(screen.getByText(/this is a program/i)).toBeInTheDocument()
})

test('is put away when read', async () => {
  const user = userEvent.setup()
  render(<EmailNotices notices={[notice]} />)
  await user.click(screen.getByRole('button', { name: /done/i }))
  expect(fetchMock).toHaveBeenCalledWith('/api/notifications/n-1/read', { method: 'POST' })
  expect(refresh).toHaveBeenCalled()
})

test('shows nothing when there is nothing to tell', () => {
  const { container } = render(<EmailNotices notices={[]} />)
  expect(container).toBeEmptyDOMElement()
})
