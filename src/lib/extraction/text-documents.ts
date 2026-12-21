// Layer 1. Word documents, plain text and saved emails, read into the same
// lines of cells a PDF produces (refocus 4B.10, 4B.11), so the label, goods-line
// and line-item readers read them unchanged. Pure apart from the parsers: bytes
// in, lines out, nothing stored or sent.

import mammoth from 'mammoth'
import { declaredUnpackedSize, TABLE_LIMITS } from './table-reader'
import PostalMime from 'postal-mime'
import type { Cell, Line } from './page-lines'
import type { DocumentReading } from './read-text'

export type TextKind = 'docx' | 'txt' | 'eml'

export interface TextReading extends DocumentReading {
  /** Names of files attached to an email, so the person knows to upload them. */
  attachments: string[]
}

const cells = (texts: string[]): Line =>
  texts.map((text, i): Cell => ({ text, x: i * 100, right: i * 100 + 90 })).filter(c => c.text)

/** Plain text: a line per line; tabs and wide gaps separate cells, as a table printed as text does. */
function textLines(text: string): Line[] {
  return text
    .split(/\r\n|\r|\n/)
    .map(line => cells(line.split(/\t| {3,}/).map(t => t.trim())))
    .filter(line => line.length > 0)
}

function decode(b: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^﻿/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(b)
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }
const plain = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Mammoth writes a small, fixed set of HTML: paragraphs, headings, list items
 * and tables. A paragraph becomes a line; a table row becomes one line with a
 * cell per column, which is how the PDF reader lays a table out.
 */
function htmlLines(html: string): Line[] {
  const lines: Line[] = []
  const blocks = /<tr>([\s\S]*?)<\/tr>|<(p|h[1-6]|li)>([\s\S]*?)<\/\2>/gi
  for (const m of html.matchAll(blocks)) {
    if (m[1] !== undefined) {
      const row = [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => plain(c[1]))
      const line = cells(row)
      if (line.length) lines.push(line)
    } else if (!/<\/?t[dhr]/.test(m[3])) {
      const line = cells([plain(m[3])])
      if (line.length) lines.push(line)
    }
  }
  return lines
}

const reading = (lines: Line[], attachments: string[] = []): TextReading =>
  lines.length
    ? { pages: [{ pageNumber: 1, lines }], partlyRead: null, unreadable: null, attachments }
    : { pages: [], partlyRead: null, unreadable: 'broken', attachments }

export async function readTextDocument(bytes: Uint8Array, kind: TextKind): Promise<TextReading> {
  if (kind === 'txt') return reading(textLines(decode(bytes)))

  if (kind === 'docx') {
    // A Word file is a zip: its size unpacked is checked before it is opened
    // (refocus 5.6), as a spreadsheet's is.
    const unpacked = declaredUnpackedSize(bytes)
    if (unpacked === null || unpacked > TABLE_LIMITS.unpackedBytes) return reading([])
    try {
      const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) })
      return reading(htmlLines(value))
    } catch {
      return reading([])
    }
  }

  try {
    const email = await PostalMime.parse(bytes)
    const head = [
      email.subject ? `Subject: ${email.subject}` : '',
      email.from?.address ? `From: ${email.from.name ? `${email.from.name} ` : ''}${email.from.address}` : '',
      email.date ? `Date: ${email.date}` : '',
    ].filter(Boolean)
    // An HTML-only email keeps its paragraphs and rows as lines.
    const body =
      email.text ??
      (email.html ?? '')
        .split(/<\/(?:p|div|tr|li|h[1-6])>|<br\s*\/?>/i)
        .map(plain)
        .filter(Boolean)
        .join('\n')
    const attachments = (email.attachments ?? []).map(a => a.filename ?? 'an unnamed attachment')
    return reading([...head.map(h => cells([h])), ...textLines(body)], attachments)
  } catch {
    return reading([])
  }
}
