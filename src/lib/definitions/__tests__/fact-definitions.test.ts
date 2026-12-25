// Refocus 4C.8: every value arbor now keeps has a plain English name.
//
// Typed facts (4C.5, 4C.6) are named by their field identifier. Without an
// entry here, fieldLabel fell back to the identifier with its underscores
// replaced, which gave "Po number", "Ghg included" and "Scope 1 co2e" on the
// review screen.

import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'
import { FACT_DEFINITIONS, SEED_DEFINITIONS } from '../catalogue'
import { fieldLabel, fieldMeaning } from '@/lib/layer3/field-label'
import { howStored } from '@/lib/layer2/confirm/facts'

const allFields = [...new Set(Object.values(DOCUMENT_FIELD_DEFINITIONS).flatMap(d => d.map(f => f.name)))]
const raw = (name: string) => {
  const words = name.replace(/_/g, ' ').trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

it('names every field of every document type from the catalogue, never from its identifier', () => {
  const unnamed = allFields.filter(name => {
    const how = howStored(name).as
    const catalogued =
      how === 'figure'
        ? SEED_DEFINITIONS.some(d => d.fieldName === name)
        : FACT_DEFINITIONS.some(d => d.fieldName === name)
    return !catalogued
  })
  expect(unnamed).toEqual([])
})

it.each(FACT_DEFINITIONS.map(d => [d.fieldName, d] as const))(
  '%s has a plain label and a definition',
  (name, d) => {
    expect(fieldLabel(name)).toBe(d.label)
    expect(d.label).not.toMatch(/_/)
    expect(d.definition).toMatch(/\.$/)
    expect(fieldMeaning(name)).toBe(d.definition)
  },
)

it.each([
  ['po_number', 'Purchase order number'],
  ['ghg_included', 'Gases included'],
  ['scope_1_co2e', 'Direct emissions'],
])('calls %s "%s", not its identifier', (name, label) => {
  expect(fieldLabel(name)).toBe(label)
  expect(fieldLabel(name)).not.toBe(raw(name))
})

it('defines each fact once', () => {
  const names = FACT_DEFINITIONS.map(d => d.fieldName)
  expect(new Set(names).size).toBe(names.length)
})

it('leaves the figures’ version 1 wording exactly as it was', () => {
  expect(fieldLabel('total_consumption_kwh', 'ENERGY')).toBe('Energy used')
})
