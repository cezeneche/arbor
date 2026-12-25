/**
 * What an email brings in (refocus 4E.12). The same files as upload are
 * accepted; the email's own text is kept when it is the document; everything
 * left out is named with a reason, so nothing is dropped silently.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sortInboundEmail } from '../inbound-email'
import { classifyFile } from '../file-kinds'

const INPUTS = join(process.cwd(), 'eval/arbor_messy/inputs')
const b64 = (b: Uint8Array | string) => Buffer.from(b).toString('base64')
const PDF = b64('%PDF-1.7\n1 0 obj\n')
const limits = { maxCount: 10, maxBytes: 50 * 1024 * 1024 }
const attach = (name: string, contentBase64 = PDF, contentType = 'application/pdf') => ({
  name,
  contentType,
  contentBase64,
})

// Case 22 sent as the email itself: its text is the delivery note.
const case22 = readFileSync(join(INPUTS, '22_email_shipment.eml'), 'utf8')
const case22Body = case22
  .split(/\r?\n\r?\n/)
  .slice(1)
  .join('\n\n')
const case23 = readFileSync(join(INPUTS, '23_email_thread.txt'), 'utf8')

test('case 22 sent as an email: its text becomes a document, kept as the email it was', () => {
  const out = sortInboundEmail(
    { fromEmail: 'despatch@borusan.example', subject: 'shipment 88402', text: case22Body, attachments: [] },
    limits,
  )
  expect(out.refused).toEqual([])
  expect(out.files).toHaveLength(1)
  const [file] = out.files
  expect(file.name).toBe('shipment 88402.eml')
  expect(file.type).toBe('message/rfc822')
  const kind = classifyFile(new Uint8Array(file.bytes))
  expect('kind' in kind && kind.kind).toBe('eml')
  const text = file.bytes.toString('utf8')
  expect(text).toContain('Subject: shipment 88402')
  expect(text).toContain('14.2 tonnes of 48.3mm welded tube')
})

test('case 23, a reply thread, is kept from the body too', () => {
  const out = sortInboundEmail({ subject: 'Re: steel for Feb', text: case23, attachments: [] }, limits)
  expect(out.files.map(f => f.name)).toEqual(['Re steel for Feb.eml'])
})

test('case 22 forwarded as an attachment is accepted as upload accepts it', () => {
  const out = sortInboundEmail(
    {
      subject: 'Fwd',
      text: 'See attached',
      attachments: [attach('shipment.eml', b64(case22), 'message/rfc822')],
    },
    limits,
  )
  expect(out.files.map(f => [f.name, f.type])).toEqual([['shipment.eml', 'message/rfc822']])
  // "See attached" is not a document, and not a file: nothing to report.
  expect(out.refused).toEqual([])
})

test('a covering note beside an attachment is not kept as a document', () => {
  const out = sortInboundEmail(
    {
      subject: 'March bill',
      text: 'Hi, March bill attached. Call me on 07700 900123. John',
      attachments: [attach('bill.pdf')],
    },
    limits,
  )
  expect(out.files.map(f => f.name)).toEqual(['bill.pdf'])
})

test('a delivery note written in the body is kept beside the attachments', () => {
  const out = sortInboundEmail(
    { subject: 'Delivery', text: case22Body, attachments: [attach('bill.pdf')] },
    limits,
  )
  expect(out.files.map(f => f.name)).toEqual(['bill.pdf', 'Delivery.eml'])
})

test('what is left out is named, with a reason', () => {
  const program = b64(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]))
  const out = sortInboundEmail(
    {
      subject: 'files',
      text: '',
      attachments: [
        attach('setup.exe', program, 'application/pdf'),
        attach('empty.pdf', ''),
        attach('bill.pdf'),
      ],
    },
    { maxCount: 10, maxBytes: 50 * 1024 * 1024 },
  )
  expect(out.files.map(f => f.name)).toEqual(['bill.pdf'])
  expect(out.refused).toEqual([
    { name: 'setup.exe', reason: expect.stringMatching(/program/i) },
    { name: 'empty.pdf', reason: 'The file is empty.' },
  ])
})

test('a file over the size limit, and files over the count, are named', () => {
  const out = sortInboundEmail(
    { attachments: [attach('a.pdf'), attach('b.pdf'), attach('c.pdf')] },
    { maxCount: 2, maxBytes: 50 * 1024 * 1024 },
  )
  expect(out.files).toHaveLength(2)
  expect(out.refused).toEqual([
    { name: 'c.pdf', reason: 'Only 2 files are taken from one email. Send the rest in another.' },
  ])

  const big = sortInboundEmail({ attachments: [attach('big.pdf')] }, { maxCount: 10, maxBytes: 4 })
  expect(big.refused).toEqual([{ name: 'big.pdf', reason: expect.stringMatching(/larger than/i) }])
})

test('an email with nothing to keep says so', () => {
  const out = sortInboundEmail({ subject: 'Hello', text: 'Thanks, John', attachments: [] }, limits)
  expect(out.files).toEqual([])
  expect(out.refused).toEqual([
    { name: 'Hello', reason: 'The email had no file arbor reads, and its text holds no figures.' },
  ])
})

test('a subject or sender cannot add lines to the kept email', () => {
  const out = sortInboundEmail(
    {
      fromEmail: 'a@b.example',
      subject: 'x\r\nBcc: someone@else.example',
      text: case22Body,
      attachments: [],
    },
    limits,
  )
  expect(out.files[0].bytes.toString('utf8')).not.toMatch(/^Bcc:/m)
})
