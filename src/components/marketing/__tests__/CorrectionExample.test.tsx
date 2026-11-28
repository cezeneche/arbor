/** @jest-environment jsdom */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CorrectionExample } from '../CorrectionExample'

// A correction is a new record. The old one stays, with the label it had.
test('shows the current record and the one it replaced, each with its own label', () => {
  render(<CorrectionExample />)
  expect(screen.getByText('Illustrative example')).toBeInTheDocument()
  const [current, replaced] = screen.getAllByRole('listitem')
  expect(within(current).getByText('12,480 kWh')).toBeInTheDocument()
  expect(within(current).getByText('Verified')).toBeInTheDocument()
  expect(within(replaced).getByText('12,408 kWh')).toBeInTheDocument()
  expect(within(replaced).getByText('Declared')).toBeInTheDocument()
  expect(within(replaced).getByText(/replaced/i)).toBeInTheDocument()
})
