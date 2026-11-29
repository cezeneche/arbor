// Deterministic probes of Arbor's pure functions. No AI, no database.
import { parseNumericValue } from '@/lib/parse-numeric'
import { resolveUnit } from '@/lib/layer2/canonical-measurement'
import { documentPeriod, NUMERIC_FIELDS } from '@/lib/review/review-policy'
import { evaluateAdmissibility } from '@/lib/extraction/admissibility'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'
import { CROSS_VALIDATION_RULES } from '@/lib/validation/cross-validation'
import { sniffFileType } from '@/lib/upload/sniff'
import { selectInboundAttachments } from '@/lib/upload/inbound-attachments'
import { findDuplicates } from '@/lib/layer2/duplicate-check'
import { validateConfirmFields } from '@/lib/layer2/confirm-validation'

const out: string[] = []
const say = (s: string) => out.push(s)
const day = (d: Date) => d.toISOString().slice(0, 10)

test('probes', () => {
  say('## numbers: input -> parsed (want)')
  for (const [raw, want] of [
    ['48,250', 48250], ['24.500,00', 24500], ['24500,5', 24500.5], ['1 234,5', 1234.5], ['12 480', 12480],
    ['£1,200.50', 1200.5], ['(500)', -500], ['-48250', -48250], ['1,5', 1.5], ['12480 kWh', 12480], ['1.234', 1.234],
    ["12'480", 12480], ['3.2e3', 3200], ['approx 500', null], ['½', null],
  ] as const) {
    const got = parseNumericValue(raw)
    say(`${got === want ? 'ok  ' : 'BAD '} ${JSON.stringify(raw)} -> ${got} (${want})`)
  }
  say('## units: resolvable?')
  for (const u of ['kWh', 'MWh', 'GWh', 'MJ', 'kg', 'KGM', 'Kgs', 't', 'tonne', 'tonnes', 'Tonnes', 'TNE', 'MT', 'metric tons', 'tons', 'ton', 'lbs', 'lb', 'LBS', 'pounds', 'Litres', 'L', 'ltr', 'Ltrs', 'm3', 'm³', 'M3', 'cbm', 'tCO2e', 'tCO2', 'kgCO2e', 'kg CO2e', 'tCO2e/t', 'pcs', 'EA', 'bundles', 'coils', 'ha', 'hectares', 'GBP', '£', 'gallons', 'km', 'MTK', ''])
    { const r = resolveUnit(u); say(`${r ? 'ok  ' : 'BAD '} ${JSON.stringify(u)} -> ${r ? r.unit : 'unsupported'}`) }
  say('## periods')
  for (const [type, v, want] of [
    ['ELECTRICITY_BILL', { period_start: '2026-03-01', period_end: '2026-03-31' }, '2026-03-01..2026-03-31'],
    ['ELECTRICITY_BILL', { period_start: '01/03/2026', period_end: '31/03/2026' }, '2026-03-01..2026-03-31'],
    ['ELECTRICITY_BILL', { period_start: '01/03/2026', period_end: '12/03/2026' }, '2026-03-01..2026-03-12'],
    ['ELECTRICITY_BILL', { period_start: '1 March 2026', period_end: '31 March 2026' }, '2026-03-01..2026-03-31'],
    ['ELECTRICITY_BILL', { period_start: '1st March 2026', period_end: '31st March 2026' }, '2026-03-01..2026-03-31'],
    ['FUEL_RECEIPT', { purchase_date: '05/04/2026' }, '2026-04-05..2026-04-05'],
    ['FUEL_RECEIPT', { purchase_date: '25/04/2026' }, '2026-04-25..2026-04-25'],
    ['SUPPLIER_INVOICE', { invoice_date: '14.02.2026' }, '2026-02-14..2026-02-14'],
    ['SUPPLIER_INVOICE', { invoice_date: '14-Feb-26' }, '2026-02-14..2026-02-14'],
    ['ELECTRICITY_BILL', {}, 'refuse (no date)'],
  ] as const) {
    const p = documentPeriod(v as Record<string, string>, { documentType: type })
    const got = p ? `${day(p.periodStart)}..${day(p.periodEnd)}` : 'refuse (no date)'
    say(`${got === want ? 'ok  ' : 'BAD '} ${type} ${JSON.stringify(v)} -> ${got} (${want})`)
  }
  say(`(process TZ offset minutes: ${new Date('2026-06-01').getTimezoneOffset()})`)

  say('## can it be Verified? (nothing is saved without a person)')
  const bill = (over: Record<string, Partial<{ rawValue: string; confidenceScore: number; flagged: boolean }>> = {}) =>
    DOCUMENT_FIELD_DEFINITIONS.ELECTRICITY_BILL.map(d => ({
      fieldName: d.name, rawValue: d.name === 'read_type' ? 'ACTUAL' : d.name === 'account_holder_name' ? 'Midland Precision Engineering Ltd' : '1', rawUnit: null,
      sourceText: 'x', confidenceScore: 0.95, flagged: false, flagReason: null, ...over[d.name],
    }))
  for (const [name, fields] of [
    ['clean', bill()],
    ['consumption at confidence 0.30, flagged', bill({ total_consumption_kwh: { confidenceScore: 0.3, flagged: true } })],
    ["another company's bill", bill({ account_holder_name: { rawValue: 'Unrelated Bakery Ltd' } })],
    ['estimated read', bill({ read_type: { rawValue: 'ESTIMATED' } })],
    ['estimated read, as printed on bills ("E" / "Estimated")', bill({ read_type: { rawValue: 'Estimated' } })],
    ['negative consumption', bill({ total_consumption_kwh: { rawValue: '-48250' } })],
    ['consumption missing', bill({ total_consumption_kwh: { rawValue: null as unknown as string } })],
  ] as const) {
    const r = evaluateAdmissibility('ELECTRICITY_BILL', fields as never, 'Midland Precision Engineering Ltd')
    say(`${name}: tier ${r.tier}, critical ${r.criticalCount}, flags [${r.flags.map(f => f.flagType + ':' + f.severity).join(', ')}]`)
  }

  say('## types whose definition has no storable field')
  for (const [t, defs] of Object.entries(DOCUMENT_FIELD_DEFINITIONS)) if (!defs.some(d => NUMERIC_FIELDS.has(d.name))) say(t)

  say('## cross-validation rules that can never fire (a side names a field nothing stores)')
  for (const r of CROSS_VALIDATION_RULES) {
    const dead = [[r.docTypeA, r.fieldA], [r.docTypeB, r.fieldB]].filter(([t, f]) => !NUMERIC_FIELDS.has(f) || !(DOCUMENT_FIELD_DEFINITIONS[t] ?? []).some(d => d.name === f))
    say(`${dead.length ? 'DEAD' : 'live'} ${r.docTypeA}.${r.fieldA} vs ${r.docTypeB}.${r.fieldB}${dead.length ? '  missing: ' + dead.map(d => d.join('.')).join(', ') : ''}`)
  }

  say('## ingestion gate')
  const b64 = (s: string) => Buffer.from(s, 'latin1').toString('base64')
  for (const [n, bytes] of [['pdf', '%PDF-1.7'], ['xlsx', 'PK\x03\x04'], ['csv', 'a,b,c'], ['eml', 'From: a@b'], ['docx', 'PK\x03\x04'], ['tiff', 'II*\x00'], ['heic (iPhone photo)', '\x00\x00\x00\x18ftypheic'], ['webp', 'RIFF....WEBP'], ['xml', '<?xml']] as const)
    say(`${n}: ${sniffFileType(Buffer.from(bytes, 'latin1')) ?? 'REJECTED'}`)
  const kept = selectInboundAttachments([{ name: 'usage.xlsx', contentType: 'x', contentBase64: b64('PK\x03\x04zzzz') }, { name: 'bill.pdf', contentType: 'x', contentBase64: b64('%PDF-1.7 x') }], { maxCount: 10, maxBytes: 1e7 })
  say(`emailed usage.xlsx + bill.pdf -> kept: ${kept.map(k => k.name).join(', ')} (no error or notice returned for the other)`)

  say('## two sites, same month: are the bills told apart?')
  const p = (s: string) => new Date(s)
  const dup = findDuplicates(
    [{ fieldName: 'total_consumption_kwh', domain: 'ENERGY', periodStart: p('2026-03-01'), periodEnd: p('2026-03-31') }],
    [{ id: 'north-works-bill', fieldName: 'total_consumption_kwh', domain: 'ENERGY', value: 100, unit: 'mj', periodStart: p('2026-03-01'), periodEnd: p('2026-03-31') }],
  )
  say(`South Works bill vs North Works bill, same month -> reported as duplicate: ${dup.length > 0}`)
  say('## confirm-time range checks')
  for (const v of ['-48250', '0', '99999999999999', '1e30'])
    say(`${v} kWh -> problems: ${JSON.stringify(validateConfirmFields([{ fieldName: 'total_consumption_kwh', confirmedValue: v, confirmedUnit: 'kWh', periodStart: '2026-03-01', periodEnd: '2026-03-31' }]).map(e => e.problem))}`)
  require('fs').writeFileSync('eval/arbor_messy/results/probes.txt', out.join('\n') + '\n')
})
