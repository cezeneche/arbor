import { readFileSync } from 'node:fs'
import { classifyFile, isAdmitted } from '../file-kinds'

// Refocus 4B.2: a file is known by its content, never by its name or the type
// the browser claims. What arbor cannot read safely is refused in plain words.
const input = (name: string) => new Uint8Array(readFileSync(`eval/arbor_messy/inputs/${name}`))
const fixture = (name: string) =>
  new Uint8Array(readFileSync(`src/lib/extraction/__tests__/fixtures/pictures/${name}`))
const bytes = (text: string) => new TextEncoder().encode(text)
const latin1 = (text: string) => new Uint8Array([...text].map(c => c.charCodeAt(0)))
const join = (...parts: (Uint8Array | string)[]) => {
  const arrays = parts.map(p => (typeof p === 'string' ? latin1(p) : p))
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0))
  let at = 0
  for (const a of arrays) out.set(a, (at += a.length) - a.length)
  return out
}
const zip = (...names: string[]) => join('PK\x03\x04', ...names.map(n => `\x14\x00\x00\x00${n}\x00\x00`))
const utf16 = (s: string) => latin1([...s].map(c => `${c}\x00`).join(''))
const cfb = (...streams: string[]) =>
  join(
    new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    new Uint8Array(504),
    ...streams.map(utf16),
  )

describe('what a file is, by its content', () => {
  it.each([
    ['a PDF', input('01_rechnung_de.pdf'), 'pdf'],
    ['a JPEG', input('13_fuel_receipt_photo.jpg'), 'jpeg'],
    ['an iPhone HEIC photo', fixture('receipt.heic'), 'heic'],
    ['a TIFF scan', fixture('receipt.tiff'), 'tiff'],
    ['an Excel workbook', input('19_deliveries.xlsx'), 'xlsx'],
    ['a CSV file', input('20_fuel_log.csv'), 'csv'],
    ['a Windows-1252 CSV with semicolons', input('21_meter_export_eu.csv'), 'csv'],
    ['a saved email', input('22_email_shipment.eml'), 'eml'],
    ['plain text', input('23_email_thread.txt'), 'txt'],
  ])('%s', (_, file, kind) => {
    expect(classifyFile(file)).toMatchObject({ kind })
  })

  it.each([
    ['a Word document', zip('[Content_Types].xml', 'word/document.xml'), 'docx'],
    ['an OpenDocument spreadsheet', zip('mimetype', 'application/vnd.oasis.opendocument.spreadsheet'), 'ods'],
    ['an old Excel workbook', cfb('Workbook'), 'xls'],
    ['XML', bytes('﻿<?xml version="1.0"?>\n<Invoice><Total>12</Total></Invoice>'), 'xml'],
    ['JSON', bytes('  [{"kWh": 12480.5}]'), 'json'],
    ['an X12 interchange', bytes('ISA*00*          *00*          *ZZ*SENDER'), 'edi'],
    ['an EDIFACT interchange', bytes("UNA:+.? 'UNB+UNOC:3+SENDER'"), 'edi'],
    [
      'a dBase table',
      join(new Uint8Array([0x03, 126, 3, 1, 2, 0, 0, 0, 97, 0, 21, 0]), new Uint8Array(20)),
      'dbf',
    ],
  ])('%s', (_, file, kind) => {
    expect(classifyFile(file)).toMatchObject({ kind })
  })

  it('reads a macro workbook as a workbook, flagged so its macros are never run', () => {
    expect(classifyFile(zip('[Content_Types].xml', 'xl/workbook.xml', 'xl/vbaProject.bin'))).toEqual({
      kind: 'xlsx',
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      macros: true,
    })
  })
})

describe('what is refused, and why', () => {
  it.each([
    ['a password-protected workbook', cfb('EncryptedPackage', 'EncryptionInfo'), /password protected/],
    ['an old Word document', cfb('WordDocument'), /Save it as \.docx/],
    ['a web page named .csv', bytes('<!DOCTYPE html><html><body><script>alert(1)</script>'), /web page/],
    ['a program renamed .csv', join('MZ\x90\x00', new Uint8Array(60)), /program/],
    ['a Linux program', join('\x7fELF', new Uint8Array(60)), /program/],
    ['random binary', new Uint8Array([0, 1, 2, 3, 250, 251, 0, 0, 9, 9]), /cannot tell what this file is/],
  ])('%s', (_, file, message) => {
    const result = classifyFile(file)
    expect(result).toHaveProperty('refused')
    expect((result as { refused: string }).refused).toMatch(message)
  })
})

describe('what is admitted today', () => {
  it('admits each kind once its reader has arrived: since 4B.12, every kind it classifies', () => {
    const kinds = [
      'pdf',
      'jpeg',
      'png',
      'heic',
      'tiff',
      'xlsx',
      'xls',
      'ods',
      'csv',
      'xml',
      'json',
      'docx',
      'txt',
      'eml',
      'edi',
      'dbf',
    ]
    expect(kinds.filter(k => !isAdmitted(k as never))).toEqual([])
  })
})
