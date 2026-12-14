// Refocus 4F.1: checks inside one document. Validation only: the results are
// flags, never new figures. Each check has a passing and a failing example.
import { checkTable, checkMeterRows, checkValues, planInsideFlags, type TableRead } from '../inside-document'

const row = (o: Partial<Record<'description' | 'quantity' | 'unit' | 'unit_price' | 'amount', string>>) => o

// Case 02 as printed: 2.4 t + 1,850 kg + 640 kg; £2,508 + £1,702 + £2,528.
const invoice: TableRead = {
  items: [
    row({
      description: 'Bright steel bar',
      quantity: '2.4',
      unit: 't',
      unit_price: '£1,045.00',
      amount: '£2,508.00',
    }),
    row({
      description: 'Flat 50x10',
      quantity: '1,850',
      unit: 'kg',
      unit_price: '£0.92',
      amount: '£1,702.00',
    }),
    row({ description: 'Alu round', quantity: '640', unit: 'kg', unit_price: '£3.95', amount: '£2,528.00' }),
  ],
  totals: { quantity: '4,890', unit: 'kg', amount: '£6,738.00' },
}

describe('lines and totals', () => {
  it('case 02 adds up: each line, the amounts and the weights in mixed units', () => {
    expect(checkTable(invoice)).toEqual([])
  })

  it('a line whose quantity times price is not its amount is flagged, by line', () => {
    const wrong = {
      ...invoice,
      items: [invoice.items[0], { ...invoice.items[1], amount: '£1,750.00' }, invoice.items[2]],
    }
    const flags = checkTable(wrong)
    expect(flags).toContainEqual({
      check: 'line-amount',
      fieldName: 'line_items',
      severity: 'WARNING',
      message: 'Line 2: 1,850 × £0.92 is 1,702.00, but the line says £1,750.00.',
    })
  })

  it('lines that do not add up to the total are flagged', () => {
    const flags = checkTable({ ...invoice, totals: { quantity: '5,890', unit: 'kg', amount: '£6,738.00' } })
    expect(flags).toEqual([
      {
        check: 'lines-total',
        fieldName: 'line_items',
        severity: 'WARNING',
        message: 'The lines add up to 4,890 kg, but the total says 5,890 kg.',
      },
    ])
    expect(checkTable({ ...invoice, totals: { amount: '£7,000.00' } })[0].message).toBe(
      'The lines add up to 6,738.00, but the total says £7,000.00.',
    )
  })

  it('units that cannot be added (bundles and kg) are not compared', () => {
    const mixed: TableRead = {
      items: [
        row({ description: 'tube', quantity: '12', unit: 'bundles' }),
        row({ description: 'caps', quantity: '4,000', unit: 'kg' }),
      ],
      totals: { quantity: '9', unit: 'kg' },
    }
    expect(checkTable(mixed)).toEqual([])
  })
})

describe('meter readings', () => {
  it('case 06: present minus previous is the consumption', () => {
    expect(checkMeterRows(['Day + Night 1,104,320 A 1,152,570 A 48,250 kWh'])).toEqual([])
    // As the reader gives the table row, cells joined by bars.
    expect(checkMeterRows(['Day + Night | 1,104,320 A | 1,152,570 A | 58,250 kWh'])).toHaveLength(1)
  })

  it('case 08: "45,118 (A) to 51,330 (A) = 6,212 m3" is read and checked', () => {
    expect(checkMeterRows(['Meter reads: 45,118 (A) to 51,330 (A) = 6,212 m3'])).toEqual([])
    expect(checkMeterRows(['Meter reads: 45,118 (A) to 51,330 (A) = 7,212 m3'])[0]).toMatchObject({
      check: 'meter',
      fieldName: 'total_consumption_m3',
    })
  })

  it('case 27: readings going backwards and a negative figure are flagged', () => {
    expect(checkMeterRows(['Day + Night | 1,104,320 A | 1,104,070 A | -48,250 kWh'])[0].message).toBe(
      'The readings 1,104,320 to 1,104,070 give -250 kWh, but the bill says -48,250 kWh.',
    )
  })

  it('other numbers on a line are not taken for readings', () => {
    expect(checkMeterRows(['Unit rate 24.61p/kWh Standing charge 92.1p/day VAT reg GB 882 1133 02'])).toEqual(
      [],
    )
    expect(checkMeterRows(['Total electricity used: 48,250 kWh'])).toEqual([])
  })

  it('readings that do not give the consumption are flagged', () => {
    expect(checkMeterRows(['Day + Night 1,104,320 A 1,152,570 A 58,250 kWh'])).toEqual([
      {
        check: 'meter',
        fieldName: 'total_consumption_kwh',
        severity: 'WARNING',
        message: 'The readings 1,104,320 to 1,152,570 give 48,250 kWh, but the bill says 58,250 kWh.',
      },
    ])
  })
})

const kwh = (value: number, over: Partial<Parameters<typeof checkValues>[0][number]> = {}) => ({
  fieldName: 'total_consumption_kwh',
  value: value * 3.6,
  unit: 'mj',
  originalValue: value,
  originalUnit: 'kWh',
  periodStart: new Date('2026-03-01T00:00:00Z'),
  periodEnd: new Date('2026-03-31T00:00:00Z'),
  ...over,
})
const today = new Date('2026-12-14T00:00:00Z')

describe('ranges by kind', () => {
  it('a month of 48,250 kWh passes', () => {
    expect(checkValues([kwh(48250)], today)).toEqual([])
  })

  it('an impossible 10^30 kWh cannot pass quietly', () => {
    expect(checkValues([kwh(1e30)], today)).toEqual([
      {
        check: 'range',
        fieldName: 'total_consumption_kwh',
        severity: 'CRITICAL',
        message:
          'total_consumption_kwh is 1e+30 kWh, far more than any one document could hold. Check it against the document.',
      },
    ])
  })

  it('a negative quantity is critical, and a zero is worth a look', () => {
    expect(checkValues([kwh(-48250)], today)[0]).toMatchObject({ check: 'range', severity: 'CRITICAL' })
    expect(checkValues([kwh(0)], today)[0]).toMatchObject({ check: 'range', severity: 'WARNING' })
  })

  it('a mass and a volume have their own limits', () => {
    const kg = {
      ...kwh(0),
      fieldName: 'quantity',
      value: 2e12,
      unit: 'kg',
      originalValue: 2e9,
      originalUnit: 't',
    }
    expect(checkValues([kg], today)[0]).toMatchObject({ severity: 'CRITICAL' })
    expect(checkValues([{ ...kg, value: 3200, originalValue: 3.2 }], today)).toEqual([])
  })
})

describe('periods', () => {
  it('a period that ends before it starts is critical (case 31)', () => {
    const flags = checkValues(
      [
        kwh(45010, {
          periodStart: new Date('2026-07-31T00:00:00Z'),
          periodEnd: new Date('2026-07-01T00:00:00Z'),
        }),
      ],
      today,
    )
    expect(flags).toEqual([
      {
        check: 'period',
        fieldName: 'total_consumption_kwh',
        severity: 'CRITICAL',
        message: 'The period ends (1 Jul 2026) before it starts (31 Jul 2026).',
      },
    ])
  })

  it('a period far in the future, or over a year long, is worth a look', () => {
    const future = checkValues(
      [
        kwh(100, {
          periodStart: new Date('2027-06-01T00:00:00Z'),
          periodEnd: new Date('2027-06-30T00:00:00Z'),
        }),
      ],
      today,
    )
    expect(future[0]).toMatchObject({ check: 'period', severity: 'WARNING' })
    const long = checkValues(
      [
        kwh(100, {
          periodStart: new Date('2024-01-01T00:00:00Z'),
          periodEnd: new Date('2026-01-01T00:00:00Z'),
        }),
      ],
      today,
    )
    expect(long[0]).toMatchObject({ check: 'period', severity: 'WARNING' })
  })

  it('one flag per problem, even when several figures share the period', () => {
    const reversed = {
      periodStart: new Date('2026-07-31T00:00:00Z'),
      periodEnd: new Date('2026-07-01T00:00:00Z'),
    }
    expect(
      checkValues([kwh(1, reversed), { ...kwh(1, reversed), fieldName: 'standing_charge' }], today),
    ).toHaveLength(1)
  })
})

describe('flags on the saved records', () => {
  const rec = (id: string, fieldName: string, kwhValue: number, over = {}) => ({
    id,
    ...kwh(kwhValue),
    fieldName,
    ...over,
  })

  it('a range problem is on its own record, and nothing is said of a sound one', () => {
    const flags = planInsideFlags(
      [rec('r1', 'total_consumption_kwh', 1e30), rec('r2', 'total_consumption_kwh', 100)],
      [],
      today,
    )
    expect(flags).toEqual([
      {
        dataRecordId: 'r1',
        flagType: 'INTERNAL_INCONSISTENCY',
        severity: 'CRITICAL',
        message: expect.stringMatching(/far more than any one document/),
      },
    ])
  })

  it('what the reading found goes on the figure it is about, or the first one', () => {
    const meter = {
      check: 'meter' as const,
      fieldName: 'total_consumption_kwh',
      severity: 'WARNING' as const,
      message: 'm',
    }
    const lines = {
      check: 'lines-total' as const,
      fieldName: 'line_items',
      severity: 'WARNING' as const,
      message: 'l',
    }
    const flags = planInsideFlags(
      [rec('r1', 'standing_charge', 5), rec('r2', 'total_consumption_kwh', 100)],
      [meter, lines],
      today,
    )
    expect(flags.map(f => [f.dataRecordId, f.message])).toEqual([
      ['r2', 'm'],
      ['r1', 'l'],
    ])
  })

  it('a period problem is a date flag', () => {
    const reversed = {
      periodStart: new Date('2026-07-31T00:00:00Z'),
      periodEnd: new Date('2026-07-01T00:00:00Z'),
    }
    expect(planInsideFlags([rec('r1', 'total_consumption_kwh', 5, reversed)], [], today)[0]).toMatchObject({
      dataRecordId: 'r1',
      flagType: 'DATE_INVALID',
      severity: 'CRITICAL',
    })
  })
})

it('a figure stored in another unit than its kind is kept in is flagged', () => {
  const flags = planInsideFlags([{ id: 'r1', ...kwh(100), domain: 'ENERGY', unit: 'kwh' }], [], today)
  expect(flags).toContainEqual({
    dataRecordId: 'r1',
    flagType: 'UNIT_INCONSISTENCY',
    severity: 'WARNING',
    message: expect.stringMatching(/stored in kwh/i),
  })
  expect(planInsideFlags([{ id: 'r1', ...kwh(100), domain: 'ENERGY' }], [], today)).toEqual([])
})
