/** @jest-environment jsdom */
// Refocus 4H.2: what else waits for a person is on Review, with why and the way to it.
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { WaitingList } from '../WaitingList'

test('each document waiting says why, and opens it', () => {
  render(
    <WaitingList
      items={[
        { documentId: 'd1', fileName: 'deliveries.xlsx', reasons: ['Columns to match'] },
        {
          documentId: 'd2',
          fileName: 'march (1).pdf',
          reasons: ['Same file as an earlier one', 'Figures to check'],
        },
      ]}
    />,
  )
  const sheet = screen.getByRole('listitem', { name: 'deliveries.xlsx' })
  expect(within(sheet).getByText('Columns to match')).toBeInTheDocument()
  expect(within(sheet).getByRole('link', { name: /open/i })).toHaveAttribute('href', '/upload/d1/review')
  expect(screen.getByText('Same file as an earlier one · Figures to check')).toBeInTheDocument()
})

test('shows nothing when nothing else waits', () => {
  const { container } = render(<WaitingList items={[]} />)
  expect(container).toBeEmptyDOMElement()
})
