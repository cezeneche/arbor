/** @jest-environment jsdom */
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }) }))
import { ReviewQueue, type ReviewDoc } from '../ReviewQueue'

const doc = (id: string, over: Partial<ReviewDoc> = {}, flagged = false): ReviewDoc => ({
  documentId: id,
  fileName: `${id}.pdf`,
  documentType: 'ELECTRICITY_BILL',
  domain: 'ENERGY',
  periodStart: '2026-03-01T00:00:00.000Z',
  periodEnd: '2026-03-31T00:00:00.000Z',
  fields: [
    {
      fieldName: 'total_consumption_kwh',
      value: '100',
      unit: 'kWh',
      flagged,
      flagReason: null,
      sourceText: 's',
      confidenceScore: 0.9,
    },
  ],
  ...over,
})

test('confirming all saves what is clear and leaves what is in doubt', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) }) as never
  render(
    <ReviewQueue
      initial={[
        doc('clear'),
        doc('unsure', {}, true),
        doc('undated', { periodStart: null, periodEnd: null }),
      ]}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Confirm everything' }))
  await waitFor(() => expect(screen.getByText(/one at a time/)).toBeInTheDocument())
  expect((global.fetch as jest.Mock).mock.calls.map(c => c[0])).toEqual(['/api/documents/clear/confirm'])
  expect(screen.getByText('unsure.pdf')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Add the dates' })).toHaveAttribute(
    'href',
    '/upload/undated/review',
  )
})

test('a unit Arbor does not know is settled on the document’s own screen', () => {
  render(
    <ReviewQueue
      initial={[doc('t', { fields: [{ ...doc('x').fields[0], fieldName: 'quantity', unit: 'tons' }] })]}
    />,
  )
  expect(screen.getByRole('link', { name: 'Check the unit' })).toBeInTheDocument()
})
