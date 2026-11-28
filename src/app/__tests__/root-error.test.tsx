/** @jest-environment jsdom */
/**
 * The root error page also catches public and sign-in pages, whose visitors have
 * no dashboard. Its way out must work for someone who is not signed in.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

jest.mock('@sentry/nextjs', () => ({ captureException: jest.fn() }))
import RootError from '../error'

test('offers a way out that works signed in or not, and a reference to quote', () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  render(<RootError error={Object.assign(new Error('boom'), { digest: 'abc123' })} reset={() => {}} />)
  expect(screen.getByRole('heading')).toHaveTextContent('This page could not be shown')
  expect(screen.getByRole('link', { name: /home page/i })).toHaveAttribute('href', '/')
  expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument()
  expect(screen.getByText(/abc123/)).toBeInTheDocument()
})
