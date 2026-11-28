/** @jest-environment jsdom */
/**
 * A supplier shares records with a buyer by the buyer's Arbor ID. The sharing
 * form said the buyer could find it in their settings; settings never showed it.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'
import { OrganisationIdCard } from '../OrganisationIdCard'

test('shows the ID and copies it', async () => {
  const user = userEvent.setup()
  const writeText = jest.fn(async () => undefined)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

  render(<OrganisationIdCard entityId="cmabc123xyz" />)
  expect(screen.getByText('cmabc123xyz')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /copy/i }))
  expect(writeText).toHaveBeenCalledWith('cmabc123xyz')
  expect(await screen.findByRole('status')).toHaveTextContent(/copied/i)
})

test('says how to copy it by hand when the browser will not', async () => {
  const user = userEvent.setup()
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: jest.fn(async () => Promise.reject(new Error('denied'))) },
    configurable: true,
  })
  render(<OrganisationIdCard entityId="cmabc123xyz" />)
  await user.click(screen.getByRole('button', { name: /copy/i }))
  expect(await screen.findByRole('status')).toHaveTextContent(/select it and copy/i)
})
