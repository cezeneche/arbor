/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { StaffPages } from '../StaffPages'

// Refocus 4H.10: Enquiries and Matches left the menu; staff reach them from Settings.
it('shows arbor staff their two pages', () => {
  render(<StaffPages isPlatformAdmin />)
  expect(screen.getByRole('link', { name: 'Enquiries' })).toHaveAttribute('href', '/admin/enquiries')
  expect(screen.getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '/admin/matches')
})

it('shows a customer nothing', () => {
  const { container } = render(<StaffPages isPlatformAdmin={false} />)
  expect(container).toBeEmptyDOMElement()
})
