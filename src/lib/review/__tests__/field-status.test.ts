// Refocus 4H.7: plain words first. A value's state in review, as a person
// says it: "Could not be read", "You typed this in", "Check this date".
import { fieldStatus } from '../field-status'

const f = (o: Partial<Parameters<typeof fieldStatus>[0]> = {}) =>
  fieldStatus({
    fieldName: 'total_consumption_kwh',
    rawValue: '48,250',
    value: '48,250',
    flagged: false,
    required: 'Needed',
    ...o,
  })

it('a value read as it stands shows whether it is needed', () => {
  expect(f()).toBe('Needed')
})

it('nothing read, nothing typed: could not be read', () => {
  expect(f({ rawValue: null, value: '' })).toBe('Could not be read')
})

it('a value the person typed or changed says so', () => {
  expect(f({ rawValue: null, value: '48,250' })).toBe('You typed this in')
  expect(f({ rawValue: '48,250', value: '58,250' })).toBe('You typed this in')
})

it('a value arbor was unsure of asks to be checked, a date as a date', () => {
  expect(f({ flagged: true })).toBe('Check this')
  expect(f({ fieldName: 'period_start', flagged: true })).toBe('Check this date')
  expect(f({ fieldName: 'invoice_date', flagged: true })).toBe('Check this date')
})
