/** @jest-environment jsdom */
// Refocus 4F.4: a value shown where it was read: the page drawn, the box on it.
import React from 'react'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'

const renderPageAsImage = jest.fn(async () => 'data:image/png;base64,AAAA')
jest.mock('unpdf', () => ({ renderPageAsImage: (...a: unknown[]) => renderPageAsImage(...(a as [])) }), {
  virtual: true,
})

import { SourceView } from '../SourceView'

beforeEach(() => {
  jest.clearAllMocks()
  global.fetch = jest.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(8),
  })) as unknown as typeof fetch
})

test('a PDF page is drawn with the box where the value was read', async () => {
  render(
    <SourceView
      documentId="doc-1"
      fileKind="pdf"
      place={{ kind: 'box', page: 2, box: [0.1, 0.25, 0.5, 0.3] }}
      sourceText="Total electricity used: 48,250 kWh"
    />,
  )
  const page = await screen.findByAltText('Page 2 of the document')
  expect(page).toHaveAttribute('src', 'data:image/png;base64,AAAA')
  expect(renderPageAsImage).toHaveBeenCalledWith(
    expect.any(Uint8Array),
    2,
    expect.objectContaining({ toDataURL: true }),
  )
  const box = screen.getByTestId('source-box')
  expect(box).toHaveStyle({ left: '10%', top: '25%', width: '40%', height: '5%' })
  expect(global.fetch).toHaveBeenCalledWith('/api/documents/doc-1/file')
})

test('a picture is shown whole, with the line it was read from', () => {
  render(
    <SourceView
      documentId="doc-1"
      fileKind="picture"
      place={{ kind: 'line', page: 1, line: 4 }}
      sourceText="DIESEL 61.42 L"
    />,
  )
  expect(screen.getByAltText('The document')).toHaveAttribute('src', '/api/documents/doc-1/file')
  expect(screen.getByText(/line 4/i)).toBeInTheDocument()
})

test('a line of a text file is named, with its text', () => {
  render(
    <SourceView
      documentId="doc-1"
      fileKind="other"
      place={{ kind: 'line', page: 1, line: 2 }}
      sourceText="Loaded 14.2 tonnes"
    />,
  )
  expect(screen.getByText(/line 2/i)).toBeInTheDocument()
  expect(screen.getByText(/Loaded 14.2 tonnes/)).toBeInTheDocument()
})

test('a value read before Arbor kept places says only its text was kept', () => {
  render(<SourceView documentId="doc-1" fileKind="pdf" place={null} sourceText="48,250 kWh" />)
  expect(screen.getByText(/only the text it was read from was kept/i)).toBeInTheDocument()
  expect(screen.getByText(/48,250 kWh/)).toBeInTheDocument()
})

test('a value typed in by a person has no place in the document', () => {
  render(<SourceView documentId="doc-1" fileKind="pdf" place={null} sourceText={null} />)
  expect(screen.getByText(/typed in by a person/i)).toBeInTheDocument()
})

test('a sheet value names its sheet and cell, and a table line its row', () => {
  const { rerender } = render(
    <SourceView
      documentId="d"
      fileKind="other"
      place={{ kind: 'sheet', sheet: 'Q1', cell: 'B7', row: null }}
      sourceText="48250"
    />,
  )
  expect(screen.getByText(/sheet Q1, cell B7/i)).toBeInTheDocument()
  rerender(
    <SourceView
      documentId="d"
      fileKind="pdf"
      place={{ kind: 'table', line: 2, row: '2 | Welded tube | 6.75 | MT' }}
      sourceText="6.75"
    />,
  )
  expect(screen.getByText(/line 2 of the document's table: “2 Welded tube 6.75 MT”/i)).toBeInTheDocument()
})
