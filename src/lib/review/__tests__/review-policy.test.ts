import { isCriticalDocumentType, digestFieldCount, summariseReviewQueue } from '../review-policy'

describe('isCriticalDocumentType', () => {
  it('is true for CBAM, customs and certificate types', () => {
    expect(isCriticalDocumentType('CBAM_DECLARATION')).toBe(true)
    expect(isCriticalDocumentType('CUSTOMS_DECLARATION')).toBe(true)
    expect(isCriticalDocumentType('PRODUCT_CERTIFICATE')).toBe(true)
    expect(isCriticalDocumentType('ENVIRONMENTAL_CERTIFICATE')).toBe(true)
  })
  it('is false for low-stakes operational docs', () => {
    expect(isCriticalDocumentType('ELECTRICITY_BILL')).toBe(false)
    expect(isCriticalDocumentType('OTHER')).toBe(false)
    expect(isCriticalDocumentType('WATER_RECORD')).toBe(false)
  })
})

describe('summariseReviewQueue', () => {
  it('returns zero minutes for an empty queue', () => {
    expect(summariseReviewQueue(0)).toEqual({ fieldCount: 0, estimatedMinutes: 0 })
  })
  it('rounds up to at least one minute for any work', () => {
    expect(summariseReviewQueue(1).estimatedMinutes).toBe(1)
  })
  it('estimates ~30s per field', () => {
    expect(summariseReviewQueue(4).estimatedMinutes).toBe(2)
    expect(summariseReviewQueue(10).estimatedMinutes).toBe(5)
  })
})

// Nothing is saved before it is checked, so every figure a document would save is
// work waiting. Counting flags alone left out a document with none.
describe('digestFieldCount', () => {
  it('counts every figure and anything else flagged', () => {
    expect(
      digestFieldCount({
        fields: [
          { fieldName: 'total_consumption_kwh', rawValue: '12400', flagged: false },
          { fieldName: 'total_consumption_m3', rawValue: '800', flagged: true },
          { fieldName: 'read_type', rawValue: 'E', flagged: true },
          { fieldName: 'supplier_name', rawValue: 'Octopus', flagged: false },
          { fieldName: 'calorific_value', rawValue: null, flagged: false },
        ],
      }),
    ).toBe(3)
  })
})
