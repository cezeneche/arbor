// The label reader on documents it was not written against. No AI, no network.
//   NODE_OPTIONS=--experimental-vm-modules npx jest --config eval/arbor_messy/jest.config.ts holdout
import { readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { readDocument } from '@/lib/extraction/read-text'
import { readByLabels } from '@/lib/extraction/label-reader'

const H = path.join(process.cwd(), 'eval/arbor_messy')

test('holdout', async () => {
  const cases = JSON.parse(readFileSync(path.join(H, 'holdout/expected.json'), 'utf8'))
  const n = { want: 0, right: 0, wrong: 0, wrongUnflagged: 0, extra: 0 }
  const out: string[] = []
  for (const c of cases) {
    const reading = await readDocument(readFileSync(path.join(H, 'holdout', c.file)).toString('base64'), 'application/pdf')
    const got = readByLabels(c.type, reading.pages)
    for (const f of got) {
      const want = c.want[f.fieldName]
      if (want) n.want++
      if (!f.rawValue) {
        if (want) out.push(`${c.file} ${f.fieldName}: not found (${want})`)
        continue
      }
      if (!want) {
        n.extra++
        out.push(`${c.file} ${f.fieldName}: extra "${f.rawValue}"${f.flagged ? ' (flagged)' : ''}`)
      } else if (f.rawValue === want) n.right++
      else {
        n.wrong++
        if (!f.flagged) n.wrongUnflagged++
        out.push(`${c.file} ${f.fieldName}: WRONG "${f.rawValue}", not "${want}"${f.flagged ? ' (flagged)' : ''}`)
      }
    }
  }
  out.unshift(`${n.right} of ${n.want} fields right, ${n.wrong} wrong (${n.wrongUnflagged} unflagged), ${n.extra} values beyond the list`)
  writeFileSync(path.join(H, 'results', process.env.HOLDOUT_OUT ?? 'holdout.txt'), out.join('\n') + '\n')
})
