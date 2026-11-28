/** @jest-environment jsdom */
/**
 * The login form: a failed company sign-in is explained, and a dropped
 * connection cannot leave the button stuck on "Signing in…".
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const signIn = jest.fn()
jest.mock('next-auth/react', () => ({ signIn: (...a: unknown[]) => signIn(...a) }))
const push = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

import LoginPage from '../page'

beforeEach(() => {
  jest.clearAllMocks()
  window.history.replaceState(null, '', '/login')
})

async function signInWith(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/email/i), 'ada@acme.test')
  await user.type(screen.getByLabelText(/password/i), 'correct horse battery')
  await user.click(screen.getByRole('button', { name: /^sign in$/i }))
}

test('explains why company sign-in sent the user back', async () => {
  window.history.replaceState(null, '', '/login?error=sso_not_configured')
  render(<LoginPage />)
  expect(await screen.findByText(/has not set up company sign-in/i)).toBeInTheDocument()
})

test('recovers when the sign-in request fails outright', async () => {
  const user = userEvent.setup()
  signIn.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  render(<LoginPage />)
  await signInWith(user)
  expect(await screen.findByText(/check your connection/i)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /^sign in$/i })).toBeEnabled()
})

test('still says a wrong password is wrong', async () => {
  const user = userEvent.setup()
  signIn.mockResolvedValueOnce({ error: 'CredentialsSignin' })
  render(<LoginPage />)
  await signInWith(user)
  expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument()
})
