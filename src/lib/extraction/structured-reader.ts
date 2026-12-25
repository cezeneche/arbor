// Layer 1. XML and JSON exports as rows and columns (refocus 4B.9). Pure.
//
// Safety first, before anything is parsed:
//   - a file over STRUCTURED_LIMITS.bytes is refused;
//   - an XML file that declares a DOCTYPE or its own entities is refused, which
//     stops external entities (XXE) and entity expansion (billion laughs);
//     the parser is also set never to expand entities;
//   - nesting deeper than STRUCTURED_LIMITS.depth is refused.
//
// Then the longest list of records in the file becomes the rows, and each
// value inside a record becomes a column, headed by its path ("Supplier Name"
// for Supplier/Name). Every cell's place is its full path in the file,
// "/GoodsReceipts/Receipt[1]/Quantity", so a stored value names where it came
// from (4B.4). Numbers and dates are read by the same rules as spreadsheets.

import { XMLParser } from 'fast-xml-parser'
import { TABLE_LIMITS, finish, type TableCell, type TableReading, type TableSheet } from './table-reader'

export const STRUCTURED_LIMITS = {
  bytes: 25 * 1024 * 1024,
  depth: 32,
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

const refuse = (refused: string): TableReading => ({ refused })

/** The deepest nesting of brackets (JSON) or elements (XML), without parsing. */
function depthOf(text: string, kind: 'xml' | 'json'): number {
  let depth = 0
  let max = 0
  if (kind === 'json') {
    let inString = false
    for (let i = 0; i < text.length; i++) {
      const ch = text[i]
      if (inString) {
        if (ch === '\\') i++
        else if (ch === '"') inString = false
      } else if (ch === '"') inString = true
      else if (ch === '[' || ch === '{') max = Math.max(max, ++depth)
      else if (ch === ']' || ch === '}') depth--
    }
    return max
  }
  for (const m of text.matchAll(/<(\/?)([A-Za-z_][^\s/>]*)[^>]*?(\/?)>/g)) {
    if (m[1]) depth--
    else if (!m[3]) max = Math.max(max, ++depth)
  }
  return max
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

/** The five entities every XML file may use, and character references: nothing else. */
function decodeXmlText(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : whole
    }
    return XML_ENTITIES[e.toLowerCase()] ?? whole
  })
}

/** "DeliveryDate" → "Delivery Date"; "@unit" → "Unit". */
function words(segment: string): string {
  const s = segment
    .replace(/^@/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const isRecord = (v: Json): v is { [k: string]: Json } => !!v && typeof v === 'object' && !Array.isArray(v)

/** The longest list of records anywhere in the file, and its path. */
function findRecords(
  root: Json,
  path: string[] = [],
): { path: string[]; records: { [k: string]: Json }[] } | null {
  let best: { path: string[]; records: { [k: string]: Json }[] } | null = null
  const consider = (c: typeof best) => {
    if (c && (!best || c.records.length > best.records.length)) best = c
  }
  if (Array.isArray(root)) {
    const records = root.filter(isRecord)
    if (records.length >= 1 && records.length >= root.length / 2) consider({ path, records })
    root.forEach((v, i) =>
      consider(findRecords(v, [...path.slice(0, -1), `${path[path.length - 1] ?? ''}[${i + 1}]`])),
    )
  } else if (isRecord(root)) {
    for (const [k, v] of Object.entries(root)) consider(findRecords(v, [...path, k]))
  }
  return best
}

/** A record's values by their path inside it, in the order they appear. */
function flatten(record: Json, into: Map<string, string>, prefix: string[] = []): void {
  if (record === null || record === undefined) return
  if (Array.isArray(record)) {
    record.forEach((v, i) => {
      const last = prefix[prefix.length - 1] ?? ''
      flatten(v, into, [...prefix.slice(0, -1), `${last}[${i + 1}]`])
    })
    return
  }
  if (isRecord(record)) {
    for (const [k, v] of Object.entries(record)) {
      // An element's own text sits under #text when it also has attributes.
      flatten(v, into, k === '#text' ? prefix : [...prefix, k])
    }
    return
  }
  const text = typeof record === 'string' ? record.trim() : String(record)
  if (text !== '') into.set(prefix.join('/'), text)
}

export function readStructured(bytes: Uint8Array, kind: 'xml' | 'json'): TableReading {
  if (bytes.length > STRUCTURED_LIMITS.bytes) {
    return refuse(
      `This file is larger than ${STRUCTURED_LIMITS.bytes / 1024 / 1024} MB. Split it into smaller files and upload those.`,
    )
  }
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '')

  if (kind === 'xml' && /<!DOCTYPE|<!ENTITY/i.test(text)) {
    return refuse(
      'This file declares its own entities (a DOCTYPE). arbor does not read those, for safety. Export it again without one.',
    )
  }
  if (depthOf(text, kind) > STRUCTURED_LIMITS.depth) {
    return refuse(
      `This file nests deeper than ${STRUCTURED_LIMITS.depth} levels. Export it flatter and upload it again.`,
    )
  }

  let root: Json
  if (kind === 'json') {
    try {
      root = JSON.parse(text) as Json
    } catch {
      return refuse('This file is not complete JSON, so it cannot be read.')
    }
  } else {
    try {
      root = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: '@',
        processEntities: false,
        htmlEntities: false,
        parseTagValue: false,
        parseAttributeValue: false,
        ignoreDeclaration: true,
        ignorePiTags: true,
        trimValues: true,
      }).parse(text) as Json
    } catch {
      return refuse('This file is not complete XML, so it cannot be read.')
    }
  }

  const found = findRecords(root)
  if (!found || found.records.length === 0) return refuse('This file has no list of records to read as rows.')
  if (found.records.length > TABLE_LIMITS.rows) {
    return refuse(
      `This file has more than ${TABLE_LIMITS.rows.toLocaleString('en-GB')} records. Split it into smaller files and upload those.`,
    )
  }

  const flat = found.records.map(r => {
    const m = new Map<string, string>()
    flatten(r, m)
    return m
  })
  const paths: string[] = []
  const seen = new Set<string>()
  for (const m of flat) for (const p of m.keys()) if (!seen.has(p) && seen.add(p)) paths.push(p)
  if (paths.length > TABLE_LIMITS.columns) {
    return refuse(
      `This file has more than ${TABLE_LIMITS.columns} values per record. Export fewer and upload it again.`,
    )
  }

  const base = `/${found.path.join('/')}`
  const name = kind === 'xml' ? 'XML' : 'JSON'
  const header: (TableCell | null)[] = paths.map((p, col) => ({
    ref: p,
    row: 0,
    col,
    text: p
      .split('/')
      .map(seg => words(seg.replace(/\[\d+\]$/, '')))
      .join(' '),
    number: null,
    date: null,
  }))
  const rows: (TableCell | null)[][] = flat.map((m, i) =>
    paths.map((p, col) => {
      const raw = m.get(p)
      if (raw === undefined) return null
      return {
        ref: `${base}[${i + 1}]/${p}`,
        row: i + 1,
        col,
        text: kind === 'xml' ? decodeXmlText(raw) : raw,
        number: null,
        date: null,
      }
    }),
  )
  const sheet: TableSheet = { name, hidden: false, hiddenRows: [], rows: [header, ...rows] }
  return { sheets: [finish(sheet, '.')], notes: [] }
}
