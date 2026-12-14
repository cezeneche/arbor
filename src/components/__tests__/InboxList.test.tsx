/** @jest-environment jsdom */
// Refocus 4H.1: in the Inbox a file is followed from arrival to saved, in one place.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { InboxList } from '../InboxList'

const at = (t: string) => new Date(`2026-12-14T${t}:00Z`).toISOString()

test('each file says where it is, with each step and the way on', () => {
  render(
    <InboxList
      items={[
        {
          id: 'd1',
          fileName: 'march.pdf',
          stage: 'needs_you',
          sentence: 'Read. Waiting for you to check it.',
          steps: [
            { label: 'Arrived', at: at('09:00') },
            { label: 'Read', at: at('09:01') },
            { label: 'Checked and saved', at: null },
          ],
        },
        {
          id: 'd2',
          fileName: 'april.pdf',
          stage: 'saved',
          sentence: 'Checked and saved.',
          steps: [
            { label: 'Arrived', at: at('08:00') },
            { label: 'Read', at: at('08:01') },
            { label: 'Checked and saved', at: at('08:30') },
          ],
        },
      ]}
    />,
  )
  const first = screen.getByRole('listitem', { name: 'march.pdf' })
  expect(within(first).getByText('Read. Waiting for you to check it.')).toBeInTheDocument()
  expect(within(first).getByRole('link', { name: /check it/i })).toHaveAttribute('href', '/upload/d1/review')
  expect(within(first).getByText(/Checked and saved: not yet/i)).toBeInTheDocument()
  const second = screen.getByRole('listitem', { name: 'april.pdf' })
  expect(within(second).getByRole('link', { name: /see what was saved/i })).toHaveAttribute(
    'href',
    '/upload/d2/review',
  )
})

test('nothing yet says how to start', () => {
  render(<InboxList items={[]} />)
  expect(screen.getByText(/nothing has arrived yet/i)).toBeInTheDocument()
})
