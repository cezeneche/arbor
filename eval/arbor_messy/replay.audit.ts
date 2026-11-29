// Replays the readings recorded in results/run.json through the current code.
// No AI and no database. Ordinary documents only: a customs or invoice reading is
// made inside Nucleos and has to be read again to change.
import { readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { confirmAsShown } from './confirm-as-shown'
import { flagAmbiguousNumbers } from '@/lib/extraction/ambiguous-numbers'
import { isCbamRelevant } from '@/lib/nucleos/cbam-relevance'
import { normaliseExtractionResponse } from '@/lib/extraction/response-schema'

type Any = any
const H = path.join(process.cwd(), 'eval/arbor_messy')

test('replay', () => {
  const run: Any[] = JSON.parse(readFileSync(path.join(H, 'results/run.json'), 'utf8'))
  const out: string[] = []
  const after = run.map(r => {
    if (!r.fields.length || isCbamRelevant(r.type)) return r
    const fields = flagAmbiguousNumbers(
      r.fields.map((f: Any) => ({ fieldName: f.name, rawValue: f.value, rawUnit: f.unit, sourceText: f.src, confidenceScore: f.conf, flagged: f.flagged, flagReason: f.why })),
      'en',
    )
    let confirm: Any
    try {
      confirm = confirmAsShown(r.type, fields, [], 'Midland Precision Engineering Ltd')
    } catch (e) {
      confirm = { outcome: 'threw', reason: String(e) }
    }
    out.push(`${r.id} ${r.file}: ${confirm.outcome}${confirm.tier ? ` (${confirm.tier === 'A' ? 'VERIFIED' : 'Declared'})` : ''} ${confirm.reason ?? ''} ${(confirm.records ?? []).map((x: Any) => `${x.fieldName}=${x.value} ${x.unit} [${x.periodStart.toISOString().slice(0, 10)}..${x.periodEnd.toISOString().slice(0, 10)}]`).join('; ')}`)
    // Nothing is saved without a person, so there are no records before Save.
    return { ...r, status: 'REVIEW_REQUIRED', autoAccepted: false, records: [], confirm }
  })
  const n = normaliseExtractionResponse({ fields: [{ fieldName: 'line_items', rawValue: [{ description: 'Tube', quantity: '6.75', unit: 'MT' }] }, { fieldName: 'quantity', rawValue: 14320, confidenceScore: 0.9 }] })!
  out.push(`line items and bare numbers kept: ${n.fields.length} of 2`)
  writeFileSync(path.join(H, 'results/replay.txt'), out.join('\n') + '\n')
  writeFileSync(path.join(H, 'results/replay.json'), JSON.stringify(after, null, 1))
  writeFileSync(path.join(H, 'results/replay.usage.jsonl'), readFileSync(path.join(H, 'results/run.usage.jsonl')))
})
