/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { RecordExample } from '../RecordExample'

// The example leads with the product at its best — a figure read from its
// source and confirmed on review is Verified — shows the words it was read
// from, and says on request exactly what that label means, so it never reads as
// more than it is.
test('shows a Verified record beside its source words and explains the label on request', async () => {
  const user = userEvent.setup()
  render(<RecordExample />)
  expect(screen.getByText('Illustrative example')).toBeInTheDocument()
  expect(screen.getByText('Verified')).toBeInTheDocument()
  expect(screen.getByText('“Electricity used: 12,480 kWh”')).toBeVisible()
  const toggle = screen.getByRole('button', { name: 'What Verified means' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByText(/not an audit of the site’s electricity use/)).not.toBeVisible()
  await user.click(toggle)
  expect(screen.getByText(/not an audit of the site’s electricity use/)).toBeVisible()
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
})

// An electricity bill with an estimated reading can never be Verified
// (admissibility spec 1.1), so the example has to show an actual one.
test('shows a bill that could be Verified', () => {
  render(<RecordExample />)
  expect(screen.getByText('Actual reading')).toBeInTheDocument()
})
