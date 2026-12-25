/** @jest-environment jsdom */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'

const push = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
import { ReviewFilter } from '../ReviewFilter'
import { fieldBox } from '@/lib/field-box'

const options = [
  { value: 'all', label: 'Everything waiting (4)' },
  { group: 'Problem' as const, value: 'duplicates', label: 'Duplicates (2)' },
  { group: 'Kind of document' as const, value: 'kind:GAS_BILL', label: 'Gas Bill (1)' },
]

it('lists everything, then problems and kinds under their headings, and shows the choice at once', () => {
  render(<ReviewFilter options={options} value="all" />)
  const select = screen.getByLabelText('Show')
  expect(select).toHaveValue('all')
  expect(screen.getByRole('group', { name: 'Problem' })).toHaveTextContent('Duplicates (2)')
  expect(screen.getByRole('group', { name: 'Kind of document' })).toHaveTextContent('Gas Bill (1)')
  fireEvent.change(select, { target: { value: 'duplicates' } })
  expect(push).toHaveBeenCalledWith('/records?show=duplicates#review')
})

// Owner, 25 December 2026: the Show dropdown is the same box as the search bar above it.
it('is drawn in the same box as the search bar', () => {
  render(<ReviewFilter options={options} value="all" />)
  const select = screen.getByLabelText('Show')
  expect(select).toHaveStyle({
    height: fieldBox.height,
    fontSize: fieldBox.fontSize,
    border: fieldBox.border,
    borderRadius: fieldBox.borderRadius,
    appearance: 'none',
  })
})

// Owner, 25 December 2026: no visible "Show" label beside the dropdown; screens are decongested.
it('shows no label beside the dropdown, but still names it for screen readers', () => {
  render(<ReviewFilter options={options} value="all" />)
  expect(screen.queryByText('Show')).not.toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Show' })).toBeInTheDocument()
})
