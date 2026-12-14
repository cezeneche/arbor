// Layer 1. Turns the positioned pieces of text on a page into lines of cells, as
// a person sees them. Pure.
import type { TextItem } from './pdf-text'

export interface Cell {
  text: string
  x: number
  right: number
  /** Top and bottom on the page, where the reader knows them (refocus 4F.4). */
  top?: number
  bottom?: number
}
export type Line = Cell[]

/** A gap wider than this many character heights starts another column. */
const COLUMN_GAP = 1.2
const SPACE_GAP = 0.15

/**
 * One line already grouped by whoever read it (the OCR engine), as cells. Its
 * words are not regrouped by height: on a tilted scan the two ends of a line
 * sit at different heights, and regrouping split "Deliver to:" from its value
 * and put them in the wrong order (refocus 4D.5).
 */
export function oneLine(items: readonly TextItem[]): Line {
  return toLines(items.map(i => ({ ...i, y: 0 })))[0] ?? []
}

export function toLines(items: readonly TextItem[]): Line[] {
  const sorted = items.filter(i => i.text.trim() !== '').sort((a, b) => a.y - b.y || a.x - b.x)
  const rows: TextItem[][] = []
  for (const item of sorted) {
    const row = rows.at(-1)
    const near =
      row && Math.abs(row[0].y - item.y) <= 0.45 * Math.min(row[0].height, item.height || row[0].height)
    if (near) row.push(item)
    else rows.push([item])
  }
  return rows.map(row => {
    const cells: Cell[] = []
    for (const item of row.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1)
      const gap = last ? item.x - last.right : Infinity
      const size = item.height || 10
      const top = item.y - (item.height || 0)
      if (last && gap < COLUMN_GAP * size) {
        const joined = gap > SPACE_GAP * size && !/\s$/.test(last.text) && !/^\s/.test(item.text) ? ' ' : ''
        last.text += joined + item.text
        last.right = Math.max(last.right, item.x + item.width)
        last.top = Math.min(last.top ?? top, top)
        last.bottom = Math.max(last.bottom ?? item.y, item.y)
      } else {
        cells.push({ text: item.text, x: item.x, right: item.x + item.width, top, bottom: item.y })
      }
    }
    return cells.flatMap(splitColumns)
  })
}

/** Some programs draw a whole row as one string, with runs of spaces for columns. */
function splitColumns(cell: Cell): Cell[] {
  if (!/\s{3,}|\t/.test(cell.text.trim())) return [{ ...cell, text: cell.text.replace(/\s+/g, ' ').trim() }]
  const perChar = cell.text.length ? (cell.right - cell.x) / cell.text.length : 0
  return [...cell.text.matchAll(/\S+(?:\s{1,2}(?=\S)\S+)*/g)].map(m => ({
    text: m[0].replace(/\s+/g, ' ').trim(),
    x: cell.x + m.index * perChar,
    right: cell.x + (m.index + m[0].length) * perChar,
    ...(cell.top !== undefined ? { top: cell.top, bottom: cell.bottom } : {}),
  }))
}

export const lineText = (line: Line): string => line.map(c => c.text).join(' | ')

/**
 * Whether a page's text is text. A font without a character map reads back as
 * private-use symbols: there is a text layer, and nothing in it can be read.
 */
export function isReadable(lines: readonly Line[]): boolean {
  const text = lines.map(lineText).join('').replace(/[\s|]/g, '')
  if (text.length < 8) return false
  const good = text.match(/[\p{L}\p{N}\p{P}\p{Sc}\p{Sm}°]/gu)?.length ?? 0
  return good / text.length > 0.85
}
