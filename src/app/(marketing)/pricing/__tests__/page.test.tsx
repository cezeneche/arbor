/** @jest-environment jsdom */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import PricingPage from '../page'

// PRD section 22 is the authority for names, prices and sizes. Capacities on
// the page come from PLAN_LIMITS, so the page cannot promise what the product
// does not enforce.

function card(section: RegExp, plan: string) {
  const heading = screen.getByRole('region', { name: section })
  return within(heading).getByRole('article', { name: plan })
}

describe('Pricing page', () => {
  beforeEach(() => render(<PricingPage />))

  it('lists the supplier plans in PRD 22.1 and 22.2', () => {
    expect(card(/supplier plans/i, 'Starter')).toHaveTextContent('Free')
    expect(card(/supplier plans/i, 'Micro')).toHaveTextContent(/£29 \/ month.*under 10 employees/i)
    expect(card(/supplier plans/i, 'Small')).toHaveTextContent(/£79 \/ month.*10–49 employees/i)
    expect(card(/supplier plans/i, 'Medium')).toHaveTextContent(/£149 \/ month.*50–249 employees/i)
  })

  it('lists the buyer plans in PRD 22.3', () => {
    expect(card(/buyer plans/i, 'Standard')).toHaveTextContent(/£299 \/ month.*up to 25 connected suppliers/i)
    expect(card(/buyer plans/i, 'Growth')).toHaveTextContent(/£599 \/ month.*up to 100 connected suppliers/i)
    expect(card(/buyer plans/i, 'Enterprise')).toHaveTextContent(
      /£1,499 \/ month.*unlimited connected suppliers/i,
    )
  })

  it('says answering a customer’s request is always free', () => {
    expect(card(/supplier plans/i, 'Starter')).toHaveTextContent(/any number of customer requests/i)
  })

  it('carries the plan into the request form', () => {
    expect(screen.getByRole('link', { name: 'Discuss Growth' })).toHaveAttribute(
      'href',
      '/request-access?audience=buyer&plan=Growth',
    )
  })
})
