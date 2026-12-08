/** @jest-environment jsdom */
/**
 * The upload form, as a user meets it.
 *
 * - Retrying after a partly failed batch must not upload the successful files
 *   again: each would be a duplicate document and spend upload allowance.
 * - "Ready" was shown the moment the file arrived, while it was still being read.
 * - The picker could not be opened from the keyboard.
 */
import React from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import '@testing-library/jest-dom'

const push = jest.fn()
jest.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: jest.fn() }) }))

const uploadDocument = jest.fn()
jest.mock('@/lib/upload/client', () => ({
  uploadDocument: (...args: unknown[]) => uploadDocument(...args),
}))

import { UploadZone } from '../UploadZone'

const pdf = (name: string) => new File(['%PDF-1.7'], name, { type: 'application/pdf' })

async function choose(user: ReturnType<typeof userEvent.setup>, files: File[]) {
  await user.upload(screen.getByLabelText('Files to upload'), files)
}

beforeEach(() => jest.clearAllMocks())

test('a retry sends only the files that failed', async () => {
  const user = userEvent.setup()
  uploadDocument
    .mockResolvedValueOnce({ ok: true, documentId: 'doc-a', status: 'PENDING' })
    .mockResolvedValueOnce({
      ok: false,
      error: 'The upload did not reach Arbor. Check your connection and try again.',
    })
    .mockResolvedValueOnce({ ok: true, documentId: 'doc-b', status: 'PENDING' })

  render(<UploadZone initialType="ELECTRICITY_BILL" />)
  await choose(user, [pdf('a.pdf'), pdf('b.pdf')])
  await user.click(screen.getByRole('button', { name: /upload 2/i }))

  expect(await screen.findByText(/check your connection/i)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /upload and extract/i }))

  expect(uploadDocument).toHaveBeenCalledTimes(3)
  expect((uploadDocument.mock.calls[2][0] as File).name).toBe('b.pdf')
})

test('an arrived file is shown as being read, not as ready', async () => {
  const user = userEvent.setup()
  uploadDocument.mockResolvedValue({ ok: true, documentId: 'doc-a', status: 'PENDING' })
  render(<UploadZone initialType="ELECTRICITY_BILL" />)
  await choose(user, [pdf('a.pdf'), pdf('b.pdf')])
  await user.click(screen.getByRole('button', { name: /upload 2/i }))

  const rows = await screen.findAllByText(/uploaded, reading now/i)
  expect(rows).toHaveLength(2)
  expect(screen.queryByText(/^ready$/i)).not.toBeInTheDocument()
})

test('a file saved without reading started says so', async () => {
  const user = userEvent.setup()
  uploadDocument.mockResolvedValue({
    ok: true,
    documentId: 'doc-a',
    status: 'REVIEW_REQUIRED',
    note: 'Your document was saved, but reading it could not be started.',
  })
  render(<UploadZone initialType="ELECTRICITY_BILL" />)
  await choose(user, [pdf('a.pdf'), pdf('b.pdf')])
  await user.click(screen.getByRole('button', { name: /upload 2/i }))
  expect(await screen.findAllByText(/reading it could not be started/i)).toHaveLength(2)
})

test('a selected file can be removed before uploading', async () => {
  const user = userEvent.setup()
  uploadDocument.mockResolvedValue({ ok: true, documentId: 'doc-a', status: 'PENDING' })
  render(<UploadZone initialType="ELECTRICITY_BILL" />)
  await choose(user, [pdf('a.pdf'), pdf('b.pdf')])

  const list = screen.getByRole('list', { name: /selected files/i })
  await user.click(within(list).getByRole('button', { name: /remove a\.pdf/i }))
  await user.click(screen.getByRole('button', { name: /upload and extract/i }))

  expect(uploadDocument).toHaveBeenCalledTimes(1)
  expect((uploadDocument.mock.calls[0][0] as File).name).toBe('b.pdf')
})

test('the picker can be reached and opened from the keyboard', async () => {
  const user = userEvent.setup()
  render(<UploadZone initialType="ELECTRICITY_BILL" />)
  const choose = screen.getByRole('button', { name: /choose files/i })
  const input = screen.getByLabelText('Files to upload') as HTMLInputElement
  const opened = jest.spyOn(input, 'click')

  await user.tab()
  expect(choose).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(opened).toHaveBeenCalled()
})

// Refocus 2.3: CBAM is switched off, so a CBAM declaration is not offered as a
// type to upload. Customs declarations and supplier invoices still are.
describe('while CBAM is switched off', () => {
  it('does not offer the CBAM declaration type', () => {
    render(<UploadZone cbamOn={false} />)
    const values = screen.getAllByRole('option').map(o => (o as HTMLOptionElement).value)
    expect(values).not.toContain('CBAM_DECLARATION')
    expect(values).toContain('CUSTOMS_DECLARATION')
    expect(values).toContain('SUPPLIER_INVOICE')
  })

  it('offers it while CBAM is on', () => {
    render(<UploadZone cbamOn />)
    expect(screen.getAllByRole('option').map(o => (o as HTMLOptionElement).value)).toContain(
      'CBAM_DECLARATION',
    )
  })
})

// Refocus 2.13: the sector must not decide whether Arbor can read a document.
it('offers agricultural and environmental document types', () => {
  render(<UploadZone />)
  const values = screen.getAllByRole('option').map(o => (o as HTMLOptionElement).value)
  for (const type of [
    'CROP_YIELD_RECORD',
    'FERTILISER_RECORD',
    'LIVESTOCK_RECORD',
    'LAND_USE_CERTIFICATE',
    'WATER_RECORD',
    'WASTE_RECORD',
    'ENVIRONMENTAL_CERTIFICATE',
  ])
    expect(values).toContain(type)
})
