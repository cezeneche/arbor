/**
 * @jest-environment jsdom
 */

// Refocus 2.8: definition agreements are parked. The list still says what each
// figure means, but offers no way to agree a wording or to ask for agreement.

import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { DefinitionsList } from '../DefinitionsList'

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }))

const definition = {
  id: 'def1',
  fieldName: 'total_consumption_kwh',
  label: 'Electricity used',
  definition: 'Electricity drawn from the grid in the billing period.',
  version: 1,
  domain: 'ENERGY',
  domainLabel: 'Energy',
  effectiveFrom: new Date('2026-01-01'),
  boundary: 'Excludes on-site generation.',
  canonicalUnit: 'MJ',
  sourceStandard: null,
  counterparties: [
    {
      agreementId: 'ag1',
      counterpartyName: 'Big Buyer Ltd',
      counterpartyEntityId: 'b1',
      weAreThe: 'supplier',
      note: null,
      proposedAt: new Date('2026-11-01'),
      status: 'PROPOSED',
      statusLabel: 'Waiting for you',
      awaitingUs: true,
      agreedVersion: null,
    },
  ],
}

function renderList(agreementsOff: boolean) {
  render(
    <DefinitionsList
      definitions={[definition] as never}
      counterparties={[{ entityId: 'b1', legalName: 'Big Buyer Ltd' }]}
      showTechnicalDetail={false}
      agreementsOff={agreementsOff}
    />,
  )
}

it('offers agreement while agreements are on', () => {
  renderList(false)
  expect(screen.getByRole('button', { name: 'Agree' })).toBeInTheDocument()
})

it('still says what the figure means, with no agreement actions, while agreements are parked', () => {
  renderList(true)
  expect(screen.getByText(/Electricity drawn from the grid/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Agree' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Ask a customer to agree/ })).not.toBeInTheDocument()
})
