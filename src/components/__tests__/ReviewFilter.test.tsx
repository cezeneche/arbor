/** @jest-environment jsdom */
import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'

const push = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
import { ReviewFilter } from '../ReviewFilter'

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
  expect(push).toHaveBeenCalledWith('/documents?show=duplicates#review')
})
