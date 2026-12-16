/** @jest-environment jsdom */
// Refocus 4H.7: plain words first. A supplier sees how sure Arbor was in words,
// with the figure on request; a buyer sees the figure as well.
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { TrustIndicator } from '../TrustIndicator'

test('a supplier sees words, with the figure on request', () => {
  render(<TrustIndicator confidenceScore={0.97} />)
  const badge = screen.getByTitle(/97|sure|high|confidence|estimate|calibrated/i)
  expect(badge.textContent).not.toMatch(/%/)
  expect(badge.getAttribute('title')).toMatch(/\d+%|\d+ ?per ?cent|calibrated|estimate/i)
})

test('a buyer sees the figure too', () => {
  render(<TrustIndicator confidenceScore={0.97} detail />)
  expect(screen.getByText(/%/)).toBeInTheDocument()
})
