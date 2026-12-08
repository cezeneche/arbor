/** @jest-environment jsdom */
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }) }))
import { ExtractionReview } from '../ExtractionReview'

// What the document does not settle is asked, not assumed: its dates, and a unit
// Arbor does not know. And a value is shown beside the words it was read from,
// because those are what the reviewer is confirming.

const field = (
  fieldName: string,
  rawValue: string | null,
  rawUnit: string | null = null,
  sourceText = '',
) => ({
  id: fieldName,
  fieldName,
  rawValue,
  rawUnit,
  sourceText,
  confidenceScore: 0.9,
  flagged: false,
  flagReason: null,
  admissibility: 'COMPULSORY' as const,
})

const doc = (documentType: string, fields: ReturnType<typeof field>[]) => ({
  id: 'doc1',
  fileName: 'f.pdf',
  documentType,
  status: 'REVIEW_REQUIRED',
  extractionJobs: [{ id: 'j', status: 'COMPLETE', extractedFields: fields }],
})
const show = (documentType: string, fields: ReturnType<typeof field>[]) =>
  render(<ExtractionReview document={doc(documentType, fields) as never} entityName="Acme Ltd" />)

const saved = () => JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body)
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm and save records' }))
beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) }) as never
})

test('asks for the period when the document states none, and saves with what was given', async () => {
  show('WASTE_RECORD', [field('quantity', '3.2', 'tonnes')])
  save()
  expect(await screen.findByText(/Add the dates these figures cover/)).toBeInTheDocument()
  expect(global.fetch).not.toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-03-01' } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-03-31' } })
  save()
  await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  expect(saved().fields[0].periodStart.slice(0, 10)).toBe('2026-03-01')
  expect(saved().fields[0].periodEnd.slice(0, 10)).toBe('2026-03-31')
})

test('does not ask when the document prints UK dates', () => {
  show('ELECTRICITY_BILL', [
    field('total_consumption_kwh', '48,250', 'kWh'),
    field('period_start', '01/03/2026'),
    field('period_end', '31/03/2026'),
  ])
  expect(screen.queryByLabelText('From')).not.toBeInTheDocument()
})

test('asks for a unit it does not know, and saves the one given', async () => {
  show('FUEL_RECEIPT', [field('quantity', '5', 'tons'), field('purchase_date', '05/04/2026')])
  fireEvent.change(screen.getByLabelText(/unit for quantity/i), { target: { value: 'tonnes' } })
  save()
  await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  expect(saved().fields[0].confirmedUnit).toBe('tonnes')
})

test('uses the unit the document gives in its own field', async () => {
  show('FUEL_RECEIPT', [field('quantity', '61.42'), field('unit', 'L'), field('purchase_date', '05/04/2026')])
  save()
  await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  expect(saved().fields[0].confirmedUnit).toBe('L')
})

test('shows the words each value was read from', () => {
  show('FUEL_RECEIPT', [
    field('quantity', '61.42', 'L', '61.42 L @ 143.9p'),
    field('purchase_date', '05/04/2026'),
  ])
  expect(screen.getByText(/61\.42 L @ 143\.9p/)).toBeInTheDocument()
})

// Refocus 4A.5: an unreadable document says so, and the fields are there to type into.
test('tells the person to type the figures in when Arbor could not read the document', () => {
  const note =
    'This is a photo or a scan, and Arbor cannot read pictures of text yet. Type the figures in from the document; they are saved as Declared.'
  render(
    <ExtractionReview
      document={
        {
          ...doc('ELECTRICITY_BILL', [field('total_consumption_kwh', null, 'kWh')]),
          extractionJobs: [
            {
              id: 'j',
              status: 'COMPLETE',
              errorMessage: note,
              extractedFields: [field('total_consumption_kwh', null, 'kWh')],
            },
          ],
        } as never
      }
      entityName="Acme Ltd"
    />,
  )
  expect(screen.getByText(note)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Confirm and save records' })).toBeInTheDocument()
})

// Refocus 4A.3: a document addressed to someone else is asked about, inline.
describe('a document addressed to another organisation', () => {
  const bill = () =>
    show('ELECTRICITY_BILL', [
      field('total_consumption_kwh', '1200', 'kWh'),
      field('period_start', '01/03/2026'),
      field('period_end', '31/03/2026'),
      field('account_holder_name', 'Northern Foundry Ltd'),
    ])
  const asked = {
    error: 'This is addressed to Northern Foundry Ltd. Is it yours?',
    code: 'ASK_OWNERSHIP',
    addressedTo: 'Northern Foundry Ltd',
  }

  test('asks whose it is, and saves with the answer when it is theirs', async () => {
    ;(global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: false, status: 409, json: async () => asked })
      .mockResolvedValue({ ok: true, json: async () => ({}) })
    bill()
    save()
    expect(
      await screen.findByText('This is addressed to Northern Foundry Ltd. Is it yours?'),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Yes, it.s ours/ }))
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2))
    expect(JSON.parse((global.fetch as jest.Mock).mock.calls[1][1].body).ownership).toBe('ours')
  })

  test('does not save when it is not theirs, and says what to do instead', async () => {
    ;(global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 409, json: async () => asked })
    bill()
    save()
    fireEvent.click(await screen.findByRole('button', { name: /No, it isn.t/ }))
    expect(await screen.findByText(/should not be saved as your organisation.s/)).toBeInTheDocument()
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })
})
