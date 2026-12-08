import { ownershipQuestion } from '../confirm/check'

// Refocus 4A.3: which document needs the question "Is it yours?".
const values = (entries: Record<string, string>) => new Map(Object.entries(entries))

describe('ownershipQuestion', () => {
  it('asks when the account holder or buyer is another organisation', () => {
    expect(
      ownershipQuestion(values({ account_holder_name: 'Northern Foundry Ltd' }), 'Acme Steel Ltd'),
    ).toEqual({
      fieldName: 'account_holder_name',
      addressedTo: 'Northern Foundry Ltd',
    })
    expect(ownershipQuestion(values({ buyer_name: 'Someone Else plc' }), 'Acme Steel Ltd')?.addressedTo).toBe(
      'Someone Else plc',
    )
  })

  it('does not ask for the organisation itself, shortened or not', () => {
    expect(ownershipQuestion(values({ account_holder_name: 'ACME STEEL' }), 'Acme Steel Ltd')).toBeNull()
    expect(
      ownershipQuestion(
        values({ importer_name: 'Midland Precision Eng. Ltd' }),
        'Midland Precision Engineering Ltd',
      ),
    ).toBeNull()
  })

  it('does not ask when the document names no one', () => {
    expect(ownershipQuestion(values({ total_consumption_kwh: '1200' }), 'Acme Steel Ltd')).toBeNull()
  })
})
