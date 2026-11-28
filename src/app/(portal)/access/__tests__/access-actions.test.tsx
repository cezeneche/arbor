/** @jest-environment jsdom */
/**
 * Granting and revoking access must never fail silently.
 *
 * Revoking used to show nothing when the server refused, so a supplier could
 * believe a buyer had lost access when it had not. A dropped connection left
 * either button busy for good.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const refresh = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: jest.fn() }) }))

import { RevokeAllForBuyer } from '../RevokeAllForBuyer'
import { GrantAccessForm } from '../GrantAccessForm'

const json = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as Response

beforeEach(() => jest.clearAllMocks())

describe('RevokeAllForBuyer', () => {
  async function confirmRevoke(user: ReturnType<typeof userEvent.setup>) {
    render(<RevokeAllForBuyer granteeEntityId="buyer-1" buyerName="Big Buyer plc" />)
    await user.click(screen.getByRole('button', { name: /revoke all access/i }))
    await user.click(screen.getByRole('button', { name: /confirm/i }))
  }

  it('says so when the server refuses, and does not pretend it worked', async () => {
    const user = userEvent.setup()
    global.fetch = jest.fn(async () => json(500, { error: 'Access could not be revoked.' }))
    await confirmRevoke(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/still has access/i)
    expect(refresh).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /confirm/i })).toBeEnabled()
  })

  it('recovers from a dropped connection', async () => {
    const user = userEvent.setup()
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await confirmRevoke(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/check your connection/i)
    expect(screen.getByRole('button', { name: /confirm/i })).toBeEnabled()
  })

  it('refreshes the page once access is revoked', async () => {
    const user = userEvent.setup()
    global.fetch = jest.fn(async () => json(200, { revoked: 2 }))
    await confirmRevoke(user)
    expect(refresh).toHaveBeenCalled()
  })
})

describe('GrantAccessForm', () => {
  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    render(<GrantAccessForm knownBuyers={[{ id: 'buyer-1', legalName: 'Big Buyer plc' }]} />)
    await user.click(screen.getByRole('button', { name: /share data with a buyer/i }))
    await user.type(screen.getByLabelText(/period from/i), '2026-07-01')
    await user.type(screen.getByLabelText(/period to/i), '2026-09-30')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /grant access/i }))
  }

  it('recovers from a dropped connection', async () => {
    const user = userEvent.setup()
    global.fetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await fillAndSubmit(user)
    expect(await screen.findByText(/check your connection/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /grant access/i })).toBeEnabled()
  })

  it('copes with a refusal that is not JSON', async () => {
    const user = userEvent.setup()
    global.fetch = jest.fn(
      async () => ({ ok: false, status: 502, json: async () => JSON.parse('<html>') }) as Response,
    )
    await fillAndSubmit(user)
    expect(await screen.findByText(/nothing was shared/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /grant access/i })).toBeEnabled()
  })

  it("asks for the buyer's Arbor ID and says where the buyer finds it", async () => {
    const user = userEvent.setup()
    render(<GrantAccessForm knownBuyers={[]} />)
    await user.click(screen.getByRole('button', { name: /share data with a buyer/i }))
    expect(screen.getByLabelText(/^buyer$/i)).toHaveAttribute(
      'placeholder',
      expect.stringMatching(/arbor id/i),
    )
    expect(screen.getByText(/settings, under organisation/i)).toBeInTheDocument()
  })
})
