/**
 * @jest-environment jsdom
 */

// Refocus 2.6: the institutional page is parked, so the footer does not link to it.

import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { PublicFooter } from '../PublicFooter'

it('does not link to the parked institutional page', () => {
  render(<PublicFooter />)
  expect(screen.queryByRole('link', { name: /institutional/i })).not.toBeInTheDocument()
})
