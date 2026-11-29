/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

jest.mock('@/components/marketing/RecordExample', () => ({ RecordExample: () => null }))
import HomePage from '../page'

// The home page names the task it helps with, in the reader's words, and keeps
// the facts the claims register requires (docs/marketing/sprint-1.md C05–C07):
// nothing is stored before it is checked, and the limits of a label are linked.

describe('Home page', () => {
  beforeEach(() => render(<HomePage />))

  it('leads with the task, not the category', () => {
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/every customer who asks/i)
  })

  it('keeps the facts the claims register requires', () => {
    expect(screen.getByText(/nothing is stored until you have checked it/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /what labels don’t claim/i })).toHaveAttribute(
      'href',
      '/how-it-works#limits',
    )
  })

  it('drops the lines that said nothing', () => {
    for (const line of [
      /clearer workflow/i,
      /operational data, ready to reuse/i,
      /available source information/i,
      /make different kinds of operational data easier to find/i,
    ])
      expect(screen.queryByText(line)).not.toBeInTheDocument()
  })
})
