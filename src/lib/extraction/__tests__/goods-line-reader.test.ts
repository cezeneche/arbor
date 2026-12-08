import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readGoodsLines } from '../goods-line-reader'
import type { Line } from '../page-lines'

// Refocus 2.2: Arbor reads customs declarations and supplier invoices itself,
// with no model and no Nucleos. The fixtures are the free test set's documents
// (eval/arbor_messy), as Arbor's PDF reader lays out their text: cells of one
// line joined by " | ". The output uses the goods-line field names review,
// confirm and the tier policy already know, so nothing after reading changes.

function pagesOf(name: string): { lines: Line[] }[] {
  const text = readFileSync(join(__dirname, 'fixtures', 'goods-lines', `${name}.txt`), 'utf8')
  return text.split('\n---page---\n').map(page => ({
    lines: page
      .split('\n')
      .filter(l => l.trim())
      .map(l => l.split(' | ').map((t, i) => ({ text: t, x: i * 100, right: i * 100 + 90 }))),
  }))
}

const read = (name: string, type: string) => {
  const rows = readGoodsLines(type, pagesOf(name))
  const value = (field: string) => rows.find(r => r.fieldName === field)?.rawValue ?? null
  const row = (field: string) => rows.find(r => r.fieldName === field)
  const lineCount = new Set(rows.map(r => /^lines\[(\d+)\]/.exec(r.fieldName)?.[1]).filter(Boolean)).size
  return { rows, value, row, lineCount }
}

describe('a customs declaration', () => {
  it('reads every goods item: code, description, origin and net mass in kg', () => {
    const d = read('04_customs_declaration', 'CUSTOMS_DECLARATION')
    expect(d.lineCount).toBe(2)
    expect(d.value('lines[0].cn_code')).toBe('73063077')
    expect(d.value('lines[0].net_mass_kg')).toBe('12200')
    expect(d.value('lines[0].description')).toMatch(/^Welded circular tubes/)
    expect(d.value('lines[0].origin_country')).toBe('TR')
    expect(d.value('lines[1].cn_code')).toBe('73079311')
    expect(d.value('lines[1].net_mass_kg')).toBe('1275.25')
  })

  it('reads the declaration itself: MRN, importer, EORI, date and origin', () => {
    const d = read('04_customs_declaration', 'CUSTOMS_DECLARATION')
    expect(d.value('entry_reference')).toBe('26GB7KQ2M4X81L9AR3')
    expect(d.value('importer_name')).toBe('MIDLAND PRECISION ENGINEERING LTD')
    expect(d.value('importer_eori')).toBe('GB417283950000')
    expect(d.value('import_date')).toBe('2026-03-19')
    expect(d.value('origin_country')).toBe('TR')
  })

  it('takes the net mass, never the gross mass printed beside it', () => {
    const d = read('04_customs_declaration', 'CUSTOMS_DECLARATION')
    expect(d.value('lines[0].net_mass_kg')).not.toBe('12480.5')
  })

  it('reads all forty items of a long declaration', () => {
    const d = read('34_customs_40_items', 'CUSTOMS_DECLARATION')
    expect(d.lineCount).toBe(40)
    for (let i = 0; i < 40; i++) {
      expect(d.value(`lines[${i}].net_mass_kg`)).toBe(String(507 + i * 7))
      expect(d.value(`lines[${i}].cn_code`)).toBe('73063077')
    }
  })

  it('keeps a 6-digit code as printed, flagged, rather than dropping the item', () => {
    const d = read('28_bad_customs_6digit', 'CUSTOMS_DECLARATION')
    expect(d.value('lines[0].cn_code')).toBe('731815')
    expect(d.row('lines[0].cn_code')?.flagReason).toMatch(/cn_code_not_8_digit/)
    expect(d.value('lines[0].net_mass_kg')).toBe('9400')
  })
})

// Refocus 4A.4: a net mass above its gross mass is impossible, so it is a
// misreading, flagged for a person to correct.
describe('net and gross mass', () => {
  it("reads each item's gross mass beside its net mass", () => {
    const d = read('04_customs_declaration', 'CUSTOMS_DECLARATION')
    expect(d.value('lines[0].gross_mass_kg')).toBe('12480.5')
    expect(d.row('lines[0].net_mass_kg')?.flagReason ?? '').not.toMatch(/net_above_gross/)
  })

  it('flags a net mass above the gross mass', () => {
    const d = read('28_bad_customs_6digit', 'CUSTOMS_DECLARATION')
    expect(d.value('lines[0].gross_mass_kg')).toBe('900')
    expect(d.row('lines[0].net_mass_kg')?.flagged).toBe(true)
    expect(d.row('lines[0].net_mass_kg')?.flagReason).toMatch(/net_above_gross/)
  })
})

describe('a supplier invoice', () => {
  it('reads a German table with its decimal commas', () => {
    const d = read('01_rechnung_de', 'SUPPLIER_INVOICE')
    expect(d.lineCount).toBe(2)
    expect(d.value('lines[0].cn_code')).toBe('72085120')
    expect(d.value('lines[0].net_mass_kg')).toBe('24500')
    expect(d.value('lines[1].cn_code')).toBe('72149910')
    expect(d.value('lines[1].net_mass_kg')).toBe('8250.5')
    expect(d.value('origin_country')).toBe('DE')
    expect(d.value('invoice_number')).toBe('RW-2026-004417')
    expect(d.value('invoice_date')).toBe('2026-02-14')
  })

  it('converts each line to kilograms, matches codes listed apart by order, and skips the total', () => {
    const d = read('02_invoice_mixed_units', 'SUPPLIER_INVOICE')
    expect(d.lineCount).toBe(3)
    expect(d.value('lines[0].net_mass_kg')).toBe('2400')
    expect(d.value('lines[1].net_mass_kg')).toBe('1850')
    expect(d.value('lines[2].net_mass_kg')).toBe('640')
    expect(d.value('lines[0].cn_code')).toBe('72155011')
    expect(d.value('lines[2].cn_code')).toBe('76042910')
    expect(d.value('origin_country')).toBe('GB')
    expect(d.value('invoice_number')).toBe('BCB/10293')
    expect(d.value('invoice_date')).toBe('2026-04-05')
  })

  it('reads a goods line written as a sentence', () => {
    const d = read('24_invoice_borusan_variant', 'SUPPLIER_INVOICE')
    expect(d.lineCount).toBe(1)
    expect(d.value('lines[0].cn_code')).toBe('73063077')
    expect(d.value('lines[0].net_mass_kg')).toBe('6750')
    expect(d.value('origin_country')).toBe('TR')
    expect(d.value('importer_eori')).toBe('GB417283950000')
    expect(d.value('invoice_number')).toBe('BMB-26-0917')
    expect(d.value('invoice_date')).toBe('2026-03-12')
  })
})

describe('names and single-item documents', () => {
  it('reads the buyer whether it follows "To:" or sits under its label', () => {
    expect(read('02_invoice_mixed_units', 'SUPPLIER_INVOICE').value('importer_name')).toBe(
      'Midland Precision Eng. Ltd',
    )
    expect(read('01_rechnung_de', 'SUPPLIER_INVOICE').value('importer_name')).toBe(
      'Midland Precision Engineering Ltd',
    )
    expect(read('26_bad_invoice_missing', 'SUPPLIER_INVOICE').value('importer_name')).toBe(
      'Midland Precision Engineering Ltd',
    )
  })

  it("reads an invoice's supplier from its letterhead, in the invoice's own field", () => {
    expect(read('01_rechnung_de', 'SUPPLIER_INVOICE').value('supplier_name')).toBe('Rheinstahl Walzwerk GmbH')
  })

  it('reads the one item of a document with no table, and marks it for checking', () => {
    const d = read('05_supplier_emissions', 'CBAM_DECLARATION')
    expect(d.lineCount).toBe(1)
    expect(d.value('lines[0].cn_code')).toBe('72139110')
    expect(d.value('lines[0].net_mass_kg')).toBe('412600')
    expect(d.row('lines[0].net_mass_kg')?.flagged).toBe(true)
    expect(d.value('origin_country')).toBe('TR')
    expect(d.value('importer_name')).toBe('Midland Precision Engineering Ltd')
  })

  it('invents no item for an invoice with no goods', () => {
    expect(read('26_bad_invoice_missing', 'SUPPLIER_INVOICE').lineCount).toBe(0)
  })
})

describe('what every reading promises', () => {
  const all = [
    ['04_customs_declaration', 'CUSTOMS_DECLARATION'],
    ['34_customs_40_items', 'CUSTOMS_DECLARATION'],
    ['28_bad_customs_6digit', 'CUSTOMS_DECLARATION'],
    ['01_rechnung_de', 'SUPPLIER_INVOICE'],
    ['02_invoice_mixed_units', 'SUPPLIER_INVOICE'],
    ['24_invoice_borusan_variant', 'SUPPLIER_INVOICE'],
    ['05_supplier_emissions', 'CBAM_DECLARATION'],
    ['26_bad_invoice_missing', 'SUPPLIER_INVOICE'],
  ] as const

  it.each(all)('%s: every value carries the text it was read from', (name, type) => {
    for (const row of read(name, type).rows.filter(r => r.rawValue !== null)) {
      expect(row.sourceText.trim()).not.toBe('')
    }
  })

  it.each(all)('%s: no CBAM calculation fields are produced', (name, type) => {
    const names = read(name, type).rows.map(r => r.fieldName)
    expect(names.filter(n => /embedded|emissions_method|production_route|carbon_price/.test(n))).toEqual([])
  })

  it('reads no goods lines from a document that has none', () => {
    const pages = [{ lines: [[{ text: 'ELECTRICITY BILL', x: 0, right: 90 }]] }]
    expect(readGoodsLines('SUPPLIER_INVOICE', pages).filter(r => r.fieldName.startsWith('lines['))).toEqual(
      [],
    )
  })
})
