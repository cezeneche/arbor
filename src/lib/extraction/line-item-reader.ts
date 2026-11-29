// Layer 1. Reads a table of goods: a heading row that names a description and a
// quantity, and the rows lined up beneath it. Pure.
import { lineText, type Cell, type Line } from './page-lines'

const COLUMNS: readonly (readonly [RegExp, string])[] = [
  [
    /^(?:goods\s+|item\s+|product\s+|material\s+)?description|^(?:product|material|goods|item|part)(?:\s+name)?$/i,
    'description',
  ],
  [/^(?:qty|quantity|no\.? of|pieces|pcs)\b|net (?:weight|mass)|^weight/i, 'quantity'],
  [/^(?:unit|uom|units|unit of measure)$/i, 'unit'],
  [/^(?:unit\s+price|price|rate)/i, 'unit_price'],
  [/^(?:supplier)$/i, 'supplier'],
]
const END = /^(?:sub\s?-?total|total|vat|net total|grand total|carriage|signed|received by|notes?\b|terms)/i

export function readLineItems(lines: readonly Line[]): { value: string; source: string } | null {
  for (let l = 0; l < lines.length; l++) {
    const heads = lines[l].flatMap(cell => {
      const kind = COLUMNS.find(([re]) => re.test(cell.text))?.[1]
      return kind ? [{ kind, cell }] : []
    })
    const has = (k: string) => heads.some(h => h.kind === k)
    if (!has('description') || !has('quantity')) continue

    const all = lines[l]
    const columnOf = (cell: Cell) => all.reduce((a, b) => (distance(b, cell) < distance(a, cell) ? b : a))
    const items: Record<string, string>[] = []
    const sources = [lineText(all)]
    for (const row of lines.slice(l + 1)) {
      if (END.test(row[0]?.text ?? '')) break
      const item: Record<string, string> = {}
      for (const cell of row) {
        const head = heads.find(h => h.cell === columnOf(cell))
        if (head && !item[head.kind]) item[head.kind] = cell.text
      }
      if (!item.description || !/\d/.test(item.quantity ?? '')) break
      items.push(item)
      sources.push(lineText(row))
    }
    if (items.length) return { value: JSON.stringify(items), source: sources.join('\n') }
  }
  return null
}

function distance(a: Cell, b: Cell): number {
  if (Math.min(a.right, b.right) > Math.max(a.x, b.x)) return 0
  return Math.min(Math.abs(a.x - b.x), Math.abs(a.right - b.right))
}
