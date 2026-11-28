/** @jest-environment jsdom */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'
import { CbamExample } from '../CbamExample'

// One goods line and where each figure came from. It has to add up, use an
// eight-digit code, leave out any price, and keep the emissions method apart
// from the evidence label (PRD 26.4).

describe('CbamExample', () => {
  beforeEach(() => render(<CbamExample />))
  const row = (name: RegExp) => within(screen.getByRole('row', { name }))

  it('says it is an example', () => {
    expect(screen.getByRole('table')).toHaveAccessibleName(/illustrative example/i)
  })

  it('shows the words behind each figure read from the declaration', () => {
    expect(row(/commodity code/i).getByText('“Commodity code: 72081000”')).toBeInTheDocument()
    expect(row(/net mass/i).getByText('“Net mass (kg): 24500.000”')).toBeInTheDocument()
    expect(row(/country of origin/i).getByText('“Country of origin: TR”')).toBeInTheDocument()
  })

  it('adds up', () => {
    expect(row(/direct emissions per tonne/i).getByText(/1\.850/)).toBeInTheDocument()
    expect(row(/embedded emissions/i).getByText(/45\.325/)).toBeInTheDocument()
    expect(24.5 * 1.85).toBeCloseTo(45.325, 6)
  })

  it('keeps the emissions method and the evidence label apart', () => {
    expect(screen.getByText('Measured')).toBeInTheDocument()
    expect(screen.getByText('Declared')).toHaveClass('mk-tier-pill')
    expect(screen.getByText(/neither decides the other/i)).toBeInTheDocument()
  })

  it('quotes no price', () => {
    expect(document.body.textContent).not.toContain('£')
  })
})
