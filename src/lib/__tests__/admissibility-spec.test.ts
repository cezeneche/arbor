// Refocus 5.4: code, spec and tests agree rule by rule. docs/admissibility-spec.md
// Part A's tables must match the field definitions the code applies, field by
// field; each Part B rule must name code and tests that exist.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8')
const spec = read('docs/admissibility-spec.md')
const partA = spec.slice(spec.indexOf('# Part A'), spec.indexOf('# Part B'))
const partB = spec.slice(spec.indexOf('# Part B'))

// Each Part A section title, by the document type the code calls it.
const TYPES: [RegExp, string][] = [
  [/^Electricity Bill/, 'ELECTRICITY_BILL'],
  [/^Gas Bill/, 'GAS_BILL'],
  [/^Fuel Purchase Receipt/, 'FUEL_RECEIPT'],
  [/^Renewable Energy Certificate/, 'RENEWABLE_CERTIFICATE'],
  [/^Production Log/, 'PRODUCTION_LOG'],
  [/^Material Intake Record/, 'MATERIAL_INTAKE'],
  [/^Bill of Materials/, 'BILL_OF_MATERIALS'],
  [/^Process Data Sheet/, 'PROCESS_DATA_SHEET'],
  [/^Freight Invoice/, 'FREIGHT_INVOICE'],
  [/^Delivery Note/, 'DELIVERY_NOTE'],
  [/^Customs Declaration/, 'CUSTOMS_DECLARATION'],
  [/^Bill of Lading/, 'BILL_OF_LADING'],
  [/^Supplier Invoice/, 'SUPPLIER_INVOICE'],
  [/^Purchase Order/, 'PURCHASE_ORDER'],
  [/^Emissions Factor Documentation/, 'EMISSIONS_FACTOR_DOC'],
  [/^Carbon Footprint Report/, 'CARBON_FOOTPRINT_REPORT'],
  [/^Waste Disposal Record/, 'WASTE_RECORD'],
  [/^Water Use Record/, 'WATER_RECORD'],
  [/^Crop Yield Record/, 'CROP_YIELD_RECORD'],
  [/^Fertiliser Application Record/, 'FERTILISER_RECORD'],
  [/^Livestock Record/, 'LIVESTOCK_RECORD'],
  [/^CBAM Declaration/, 'CBAM_DECLARATION'],
  [/^Product Certificate/, 'PRODUCT_CERTIFICATE'],
  [/^Environmental Management Certificate/, 'ENVIRONMENTAL_CERTIFICATE'],
  [/^Chain of Custody Document/, 'CHAIN_OF_CUSTODY'],
  [/^Audit Report/, 'AUDIT_REPORT'],
  [/^ESG \/ Sustainability Report/, 'ESG_REPORT'],
  [/^Land Use Certificate/, 'LAND_USE_CERTIFICATE'],
  [/^Supplier Questionnaire/, 'SUPPLIER_QUESTIONNAIRE'],
]

function specTables(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  for (const section of partA.split(/^### /m).slice(1)) {
    const title = section.split('\n')[0].replace(/^\d+\.\d+ /, '')
    const type = TYPES.find(([re]) => re.test(title))?.[1]
    if (!type) throw new Error(`Part A section with no document type: ${title}`)
    out[type] = Object.fromEntries(
      [...section.matchAll(/^\| ([a-z_0-9]+) \| [^|]* \| ([A-Za-z]+)/gm)].map(m => [
        m[1],
        m[2].toLowerCase(),
      ]),
    )
  }
  return out
}

describe('docs/admissibility-spec.md', () => {
  const tables = specTables()

  it('has a section for every document type the code defines fields for, and no other', () => {
    expect(Object.keys(tables).sort()).toEqual(Object.keys(DOCUMENT_FIELD_DEFINITIONS).sort())
  })

  it.each(Object.keys(DOCUMENT_FIELD_DEFINITIONS))(
    '%s: every field and its admissibility match the code',
    type => {
      const code = Object.fromEntries(DOCUMENT_FIELD_DEFINITIONS[type].map(d => [d.name, d.admissibility]))
      expect(tables[type]).toEqual(code)
    },
  )

  it('names, for every Part B rule, code and tests that exist', () => {
    const rules = partB.split(/^### /m).slice(1)
    expect(rules.map(r => r.slice(0, 2))).toEqual(['B1', 'B2', 'B3', 'B4', 'B5'])
    const missing: string[] = []
    for (const rule of rules) {
      const code = rule.match(/^- Code: (.*)$/m)?.[1] ?? ''
      const files = [...code.matchAll(/`([^`]+)`/g)].map(m => m[1])
      if (files.length === 0) missing.push(`${rule.slice(0, 3)}: no code named`)
      for (const f of files) if (!existsSync(path.join(ROOT, f))) missing.push(`${rule.slice(0, 3)}: ${f}`)
      const tests = [...rule.matchAll(/^ {2}- `([^`]+)`: "([^"]+)"$/gm)]
      if (tests.length === 0) missing.push(`${rule.slice(0, 3)}: no tests named`)
      for (const [, file, title] of tests) {
        const src = existsSync(path.join(ROOT, file)) ? read(file) : ''
        const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const named = new RegExp(`(it|test|describe)(\\.each\\([^)]*\\))?\\(\\s*['"\`][^'"\`]*${escaped}`)
        const row = new RegExp(`\\[\\s*['"\`]${escaped}`)
        if (!named.test(src) && !row.test(src)) missing.push(`${rule.slice(0, 3)}: ${file}: "${title}"`)
      }
    }
    expect(missing).toEqual([])
  })

  // B1 and B4, proved here: the save for spreadsheets and exports has one tier.
  it('every row a spreadsheet or export saves is Declared', () => {
    const tiers = [...read('src/lib/layer2/sheet-save.ts').matchAll(/trustTier: ([^,\n]+)/g)].map(m =>
      m[1].trim(),
    )
    expect(tiers.length).toBeGreaterThan(0)
    expect(new Set(tiers)).toEqual(new Set(["'B'"]))
  })
})
