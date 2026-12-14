/** @jest-environment jsdom */
// Refocus 4H.4: every current sharing and download action is reachable in two
// steps: Export in the menu, then the action.
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { ExportHub } from '../ExportHub'

test('every way out is one click from the Export page', () => {
  render(<ExportHub />)
  const hrefs = screen.getAllByRole('link').map(a => a.getAttribute('href'))
  expect(hrefs).toEqual([
    '/api/records/export?format=csv',
    '/api/records/export?what=facts',
    '/api/records/export?format=json',
    '/shares',
    '/access',
    '/settings/api-keys',
    '/settings/webhooks',
  ])
})
