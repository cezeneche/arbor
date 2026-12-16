// Refocus 4B.5: a mapping a person confirmed is used for the next file with the
// same layout, so it needs no matching; a changed layout is never matched
// silently; and no column is lost.

import { readFileSync } from 'fs'
import { readSheets, type SheetSummary } from '../read-sheet'
import { applyRemembered, rememberedColumns } from '../remembered'

function deliveries(): SheetSummary {
  const r = readSheets(
    new Uint8Array(readFileSync('eval/arbor_messy/inputs/19_deliveries.xlsx')),
    'xlsx',
    'MATERIAL_INTAKE',
  )
  if ('unreadable' in r) throw new Error(r.unreadable)
  return r.sheets[0]
}

// What the person confirmed last time: the supplier code is a site reference.
const confirmed = () => {
  const s = deliveries()
  return rememberedColumns(
    s,
    s.suggestion.columns.map(c => ({ column: c.column, field: c.column === 1 ? 'receiving_site' : c.field })),
  )
}

it('reads the next file of the same layout with the confirmed columns, asking nothing', () => {
  const next = applyRemembered(deliveries(), 'MATERIAL_INTAKE', confirmed())
  expect(next.remembered).toBe(true)
  expect(next.suggestion.question).toBeNull()
  expect(next.suggestion.columns[1].field).toBe('receiving_site')
})

it('never applies a mapping to a sheet whose headings differ, even by one word', () => {
  const s = deliveries()
  const changed: SheetSummary = {
    ...s,
    columns: s.columns.map(c => (c.index === 4 ? { ...c, header: 'Weight Gross' } : c)),
  }
  const next = applyRemembered(changed, 'MATERIAL_INTAKE', confirmed())
  expect(next.remembered).toBeUndefined()
  expect(next.suggestion).toEqual(changed.suggestion)
})

it('never applies a mapping that names a field this kind of document no longer holds', () => {
  const stale = confirmed().map(c => (c.column === 0 ? { ...c, field: 'shoe_size' } : c))
  expect(applyRemembered(deliveries(), 'MATERIAL_INTAKE', stale).remembered).toBeUndefined()
})

it('keeps every column, with its heading, in what it remembers', () => {
  const s = deliveries()
  expect(confirmed()).toHaveLength(s.columns.length)
  expect(confirmed()[1]).toEqual({ column: 1, header: 'Supplier Code', field: 'receiving_site' })
})

it('applies nothing when nothing was confirmed before', () => {
  expect(applyRemembered(deliveries(), 'MATERIAL_INTAKE', null)).toEqual(deliveries())
})
