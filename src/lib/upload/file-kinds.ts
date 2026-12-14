// What a file is, by its content (refocus 4B.2). Pure.
//
// The name and the type a browser or email claims are chosen by whoever sent the
// file, so neither decides anything here: the bytes do. A kind is *admitted*
// only once Arbor has a reader for it (4B.3 onwards); until then an upload of
// that kind is refused honestly rather than stored and left unread. What cannot
// be read safely is refused in plain words.

export type FileKind =
  | 'pdf'
  | 'jpeg'
  | 'png'
  | 'heic'
  | 'tiff'
  | 'xlsx'
  | 'xls'
  | 'ods'
  | 'docx'
  | 'csv'
  | 'txt'
  | 'xml'
  | 'json'
  | 'eml'
  | 'edi'
  | 'dbf'

export type ClassifiedFile = { kind: FileKind; mime: string; macros?: true } | { refused: string }

export const MIME: Record<FileKind, string> = {
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  tiff: 'image/tiff',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  csv: 'text/csv',
  txt: 'text/plain',
  xml: 'application/xml',
  json: 'application/json',
  eml: 'message/rfc822',
  edi: 'application/edi-x12',
  dbf: 'application/x-dbf',
}

/** Kinds Arbor has a reader for. Each item of 4B adds its kinds as its reader lands. */
const ADMITTED: ReadonlySet<FileKind> = new Set<FileKind>([
  'pdf',
  'jpeg',
  'png',
  // 4D.3: HEIC photos and TIFF scans, read by OCR like JPEG and PNG.
  'heic',
  'tiff',
  // 4B.10, 4B.11: Word, plain text and saved email, read as lines of text.
  'docx',
  'txt',
  'eml',
  // 4B.6: spreadsheets and CSV, read cell by cell and saved row by row.
  'xlsx',
  'xls',
  'ods',
  'csv',
  // 4B.9: XML and JSON exports, read safely and as rows.
  'xml',
  'json',
  // 4B.12: legacy exports. Fixed-width text arrives as text and is told apart by its contents.
  'edi',
  'dbf',
])

export const EXTENSION: Record<FileKind, string> = {
  pdf: 'pdf',
  jpeg: 'jpg',
  png: 'png',
  heic: 'heic',
  tiff: 'tiff',
  xlsx: 'xlsx',
  xls: 'xls',
  ods: 'ods',
  docx: 'docx',
  csv: 'csv',
  txt: 'txt',
  xml: 'xml',
  json: 'json',
  eml: 'eml',
  edi: 'edi',
  dbf: 'dbf',
}

/** The admitted kind a MIME type or a file name's extension names, for signing an upload path. */
export function admittedKindFor(mime: string, fileName = ''): FileKind | null {
  const byMime = (Object.keys(MIME) as FileKind[]).find(k => MIME[k] === mime)
  const ext = fileName.toLowerCase().split('.').pop() ?? ''
  const byName = (Object.keys(EXTENSION) as FileKind[]).find(
    k =>
      EXTENSION[k] === ext ||
      (k === 'jpeg' && ext === 'jpeg') ||
      (k === 'tiff' && ext === 'tif') ||
      (k === 'heic' && ext === 'heif'),
  )
  const kind = byMime ?? byName ?? null
  return kind && ADMITTED.has(kind) ? kind : null
}

/** What an upload refused only because Arbor cannot read its kind yet is told. */
export const NOT_READ_YET =
  'Arbor cannot read this kind of file yet. Upload it as a PDF, a photo, a spreadsheet, a CSV, XML, JSON, EDI or dBase export, a Word document, a text file or a saved email.'

export function isAdmitted(kind: FileKind): boolean {
  return ADMITTED.has(kind)
}

export const REFUSED = {
  password:
    'This file is password protected, so Arbor cannot open it. Save a copy without the password and upload that.',
  doc: 'This is an old Word document, which Arbor cannot read. Save it as .docx and upload that.',
  html: 'This is a web page, not a document or a data file. Save the figures as a spreadsheet, CSV or PDF and upload that.',
  program: 'This is a program, not a document. Arbor does not accept programs.',
  unknown: 'Arbor cannot tell what this file is. Upload it as a PDF, a photo, a spreadsheet or a CSV.',
} as const

const startsWith = (b: Uint8Array, magic: number[], at = 0) =>
  b.length >= at + magic.length && magic.every((m, i) => b[at + i] === m)

/** The bytes as Latin-1 text: every byte maps to one character, so names inside containers can be searched. */
const latin1 = (b: Uint8Array, max = b.length) => {
  let s = ''
  for (let i = 0; i < Math.min(b.length, max); i++) s += String.fromCharCode(b[i])
  return s
}
const utf16 = (s: string) => [...s].map(c => `${c}\x00`).join('')

function zipKind(b: Uint8Array): ClassifiedFile {
  const names = latin1(b)
  if (names.includes('application/vnd.oasis.opendocument.spreadsheet')) return { kind: 'ods', mime: MIME.ods }
  if (names.includes('word/document')) return { kind: 'docx', mime: MIME.docx }
  if (names.includes('xl/workbook') || names.includes('xl/worksheets')) {
    // Read for values only; the macros are never run, and are not why it was sent.
    return names.includes('xl/vbaProject.bin')
      ? { kind: 'xlsx', mime: MIME.xlsx, macros: true }
      : { kind: 'xlsx', mime: MIME.xlsx }
  }
  return { refused: REFUSED.unknown }
}

function oleKind(b: Uint8Array): ClassifiedFile {
  const names = latin1(b)
  // An encrypted .xlsx or .docx is an OLE container holding an EncryptedPackage.
  if (names.includes(utf16('EncryptedPackage'))) return { refused: REFUSED.password }
  if (names.includes(utf16('WordDocument'))) return { refused: REFUSED.doc }
  if (names.includes(utf16('Workbook')) || names.includes(utf16('Book')))
    return { kind: 'xls', mime: MIME.xls }
  return { refused: REFUSED.unknown }
}

/** A dBase table: a version byte, a valid last-updated date and a sane header. */
function looksLikeDbf(b: Uint8Array): boolean {
  if (b.length < 32 || ![0x02, 0x03, 0x30, 0x31, 0x32, 0x43, 0x63, 0x83, 0x8b, 0xcb, 0xf5].includes(b[0]))
    return false
  const [month, day] = [b[2], b[3]]
  const headerLength = b[8] | (b[9] << 8)
  const recordLength = b[10] | (b[11] << 8)
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 && headerLength >= 33 && recordLength >= 1
}

/** The file as text, when it is text: UTF-8, or a Windows code page with no control characters. */
function asText(b: Uint8Array): string | null {
  const sample = b.subarray(0, 64 * 1024)
  if (sample.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(sample)
  } catch {
    const text = latin1(sample)
    return /[\x00-\x08\x0e-\x1f]/.test(text) ? null : text
  }
}

const SEPARATORS = [',', ';', '\t', '|']

/**
 * Lines that split into the same number of columns (two or more) on one
 * separator, nearly all of them: a table, not prose that happens to use commas.
 */
function looksLikeCsv(text: string): boolean {
  const lines = text
    .split(/\r\n|\r|\n/)
    .filter(l => l.trim())
    .slice(0, 20)
  if (lines.length < 2) return false
  return SEPARATORS.some(sep => {
    const counts = lines.map(l => l.split(sep).length)
    const tally = new Map<number, number>()
    for (const c of counts) if (c >= 2) tally.set(c, (tally.get(c) ?? 0) + 1)
    const most = Math.max(0, ...tally.values())
    return most >= Math.ceil(lines.length * 0.8)
  })
}

const EMAIL_HEADER = /^(?:received|return-path|from|to|subject|date|message-id|mime-version|delivered-to):/im

export function classifyFile(b: Uint8Array): ClassifiedFile {
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46])) return { kind: 'pdf', mime: MIME.pdf }
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'png', mime: MIME.png }
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { kind: 'jpeg', mime: MIME.jpeg }
  // TIFF scans and iPhone HEIC photos (refocus 4D.3).
  if (startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a])) {
    return { kind: 'tiff', mime: MIME.tiff }
  }
  if (b.length >= 12 && String.fromCharCode(...b.subarray(4, 8)) === 'ftyp') {
    const brand = String.fromCharCode(...b.subarray(8, 12))
    if (['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) {
      return { kind: 'heic', mime: MIME.heic }
    }
  }
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04])) return zipKind(b)
  if (startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return oleKind(b)
  // Windows, Linux and macOS programs, whatever they are named.
  if (
    startsWith(b, [0x4d, 0x5a]) ||
    startsWith(b, [0x7f, 0x45, 0x4c, 0x46]) ||
    startsWith(b, [0xca, 0xfe, 0xba, 0xbe]) ||
    startsWith(b, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWith(b, [0xce, 0xfa, 0xed, 0xfe])
  ) {
    return { refused: REFUSED.program }
  }
  if (looksLikeDbf(b)) return { kind: 'dbf', mime: MIME.dbf }

  const text = asText(b)
  if (text === null) return { refused: REFUSED.unknown }
  const start = text.replace(/^﻿/, '').trimStart()
  if (/^(?:<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]|<script[\s>])/i.test(start)) {
    return { refused: REFUSED.html }
  }
  if (start.startsWith('<')) return { kind: 'xml', mime: MIME.xml }
  if (/^ISA[*|~^]/.test(start) || /^UN[AB][:+]/.test(start)) return { kind: 'edi', mime: MIME.edi }
  if (/^[[{]/.test(start)) return { kind: 'json', mime: MIME.json }
  if (EMAIL_HEADER.test(start.split(/\r?\n\r?\n/)[0] ?? '') && /^\S+:/.test(start)) {
    return { kind: 'eml', mime: MIME.eml }
  }
  if (looksLikeCsv(start)) return { kind: 'csv', mime: MIME.csv }
  return { kind: 'txt', mime: MIME.txt }
}

/** The file extension Arbor stores a file of this MIME type under. */
export function extensionOfMime(mime: string): string {
  const kind = (Object.keys(MIME) as FileKind[]).find(k => MIME[k] === mime)
  return kind ? EXTENSION[kind] : 'bin'
}
