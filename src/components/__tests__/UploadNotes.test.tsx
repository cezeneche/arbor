/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { UploadNotes } from '../UploadNotes'

// Owner, 25 December 2026: the notes under the upload box, one point per line.
it('lists each point on its own line, each marked with an asterisk', () => {
  render(<UploadNotes formats="PDF, photo or scan" uploadEmail={null} />)
  expect(screen.getByRole('list')).toHaveStyle({ listStyleType: '"*  "' })
  expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual([
    'Accepted: PDF, photo or scan.',
    'Up to 50 MB each.',
    'A spreadsheet or export is saved as Declared: it is your own record.',
    'Only your organisation, and those you give access to, can see your files.',
  ])
})

it('adds the upload address as its own point when there is one', () => {
  render(<UploadNotes formats="PDF" uploadEmail="files+abc@in.example" />)
  expect(screen.getAllByRole('listitem')).toHaveLength(5)
  expect(screen.getByText('files+abc@in.example')).toBeInTheDocument()
})
