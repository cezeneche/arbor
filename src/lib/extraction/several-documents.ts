// Several documents in one file (refocus 4E.11). Layer 1, pure: no DB, no AI.
//
// A scanner run over a pile of bills makes one PDF of many. Saved as one, two
// bills become one record. So each page is looked at for what starts a document:
// - its page numbering starts again ("Page 1 of 2" after page 1), or
// - it carries the same label as the pages before with a different value (an
//   invoice number, a receipt number, a billing period).
// A page with no such label belongs to the document before it, and different
// labels are never compared (an order number is not another invoice).

// The value must hold a digit: "Invoice date …" and "Bill to: …" are not numbers.
// Anywhere in a line: a page laid out in columns puts "Invoice SVE-1" beside
// "Account holder: …" on one line of text.
const IDENTITY =
  /\b(invoice|bill|receipt|delivery note|credit note|document|certificate|statement|order|ref(?:erence)?)\s*(?:no\.?|number|num\.?|nr\.?|#)?\s*[:#]?\s*(?=[A-Za-z0-9\-/.]*\d)([A-Za-z0-9][A-Za-z0-9\-/.]{1,40})/gi
const PERIOD = /\b(?:billing|bill|statement|invoice)\s+period\s*:\s*(.{6,60})$/i
const PAGE_ONE = /\bpage\s*1\s*(?:of|\/)\s*\d+\b/i

export interface FilePart {
  /** First page, from 1. */
  from: number
  to: number
}

function identities(page: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const line of page.split('\n')) {
    for (const id of line.matchAll(IDENTITY)) {
      const label = id[1].toLowerCase().replace(/^reference$/, 'ref')
      if (!found.has(label)) found.set(label, id[2].replace(/[.]+$/, '').toUpperCase())
    }
    const period = PERIOD.exec(line)
    if (period && !found.has('period')) found.set('period', period[1].replace(/\s+/g, ' ').trim())
  }
  return found
}

/** The documents a file holds, by page. One part means one document. */
export function documentsInFile(pages: readonly string[]): { count: number; parts: FilePart[] } {
  if (pages.length === 0) return { count: 1, parts: [] }
  const parts: FilePart[] = [{ from: 1, to: 1 }]
  let current = identities(pages[0])
  for (let i = 1; i < pages.length; i++) {
    const here = identities(pages[i])
    const startsAgain = PAGE_ONE.test(pages[i])
    const differs = [...here].some(([label, value]) => current.has(label) && current.get(label) !== value)
    if (startsAgain || differs) {
      parts.push({ from: i + 1, to: i + 1 })
      current = here
    } else {
      parts[parts.length - 1].to = i + 1
      for (const [label, value] of here) if (!current.has(label)) current.set(label, value)
    }
  }
  return { count: parts.length, parts }
}

/** What the reading records, and a person's answer when they say it is one. */
export interface SeveralDocuments {
  count: number
  parts: FilePart[]
  oneDocument?: { by: string; at: string }
}

/** Still to be asked: the file seems to hold several, and nobody has said it is one. */
export function severalUnanswered(rawOutput: unknown): SeveralDocuments | null {
  const several = (rawOutput as { severalDocuments?: SeveralDocuments } | null)?.severalDocuments
  return several && several.count > 1 && !several.oneDocument ? several : null
}
