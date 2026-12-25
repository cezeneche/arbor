/** @jest-environment jsdom */
// Refocus 4H.4, reshaped in 4H.11 (owner, 25 December 2026): Export is two
// things, downloading your data and sharing it with a customer. Connecting
// your own systems lives in Settings.
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { ExportHub } from '../ExportHub'

test('downloading and sharing are each one click from the Export page', () => {
  render(<ExportHub />)
  expect(screen.getAllByRole('heading').map(h => h.textContent)).toEqual([
    'Download your data',
    'Share with a customer',
  ])
  expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual([
    '/api/records/export?format=csv',
    '/api/records/export?what=facts',
    '/api/records/export?format=json',
    '/shares',
    '/access',
  ])
})

// Owner, 25 December 2026: the pack for an auditor moved here from Records.
test('the download card carries the pack for an auditor when the page gives one', () => {
  render(<ExportHub auditPackage={<button type="button">Pack for an auditor</button>} />)
  const download = screen.getByRole('region', { name: 'Download your data' })
  expect(download).toContainElement(screen.getByRole('button', { name: 'Pack for an auditor' }))
})
