/** @jest-environment jsdom */
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }))
import { UploadZone } from '../UploadZone'

// Owner, 25 December 2026: the kind-of-document dropdown is the same box as the
// reporting-period date beneath it, full width and the same height.
it('draws the document-type dropdown the same size as the date field', () => {
  render(<UploadZone cbamOn={false} />)
  const select = screen.getByLabelText('Document type')
  const date = screen.getByLabelText(/Reporting period end/)
  for (const field of [select, date]) expect(field).toHaveStyle({ width: '100%', height: '44px' })
  expect(select).toHaveStyle({ appearance: 'none' })
})
