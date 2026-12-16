// What an email brings into Arbor (refocus 4E.12). Not Layer 1/2/3: this is
// transport, deciding only which files go on to be read.
//
// - Attachments are judged by their bytes, exactly as uploads are (the sender
//   controls the declared type and name), within the same size limit, up to a
//   number per email.
// - The email's own text is kept as a document when it holds figures (a number
//   with a unit), kept as the email it was, so it reads like an uploaded .eml.
//   A covering note ("bill attached, call me on …") is not.
// - Everything left out is named with a reason, for the organisation's own
//   users. Nothing goes back to the sender: the address can be faked.
import { classifyFile, isAdmitted, NOT_READ_YET } from '@/lib/upload/file-kinds'
import type { RawInboundAttachment, AcceptedAttachment } from '@/lib/upload/inbound-attachments'

export interface InboundEmail {
  fromEmail?: string
  subject?: string
  text?: string
  attachments: RawInboundAttachment[]
}

export interface LeftOut {
  name: string
  reason: string
}

const MB = 1024 * 1024
const FIGURE =
  /\d[\d,.]*\s?(?:t|tonnes?|tons?|kg|kgs|kilos?|g|lbs?|kwh|mwh|gwh|kw|mw|l|litres?|liters?|m3|m³|gallons?|therms?|tco2e?|kgco2e?|pcs|pieces?|pallets?|units)\b/i

/** One line, no line breaks: a subject or sender cannot add headers to the kept email. */
const oneLine = (s: string | undefined) => (s ?? '').replace(/[\r\n]+/g, ' ').trim()

function fileNameOf(subject: string): string {
  const name = subject
    .replace(/[^\p{L}\p{N} _\-.]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${name || 'Email'}.eml`
}

function asEmail(e: InboundEmail): AcceptedAttachment {
  const subject = oneLine(e.subject)
  const message = [
    `From: ${oneLine(e.fromEmail) || 'unknown'}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    e.text ?? '',
  ].join('\r\n')
  return { name: fileNameOf(subject), type: 'message/rfc822', bytes: Buffer.from(message, 'utf8') }
}

export function sortInboundEmail(
  email: InboundEmail,
  { maxCount, maxBytes }: { maxCount: number; maxBytes: number },
): { files: AcceptedAttachment[]; refused: LeftOut[] } {
  const files: AcceptedAttachment[] = []
  const refused: LeftOut[] = []

  for (const att of email.attachments ?? []) {
    const bytes = Buffer.from(att.contentBase64 ?? '', 'base64')
    if (bytes.length === 0) {
      refused.push({ name: att.name, reason: 'The file is empty.' })
      continue
    }
    if (bytes.length > maxBytes) {
      refused.push({
        name: att.name,
        reason: `The file is larger than ${Math.round(maxBytes / MB) || 1} MB. Upload it from the Uploads page.`,
      })
      continue
    }
    const file = classifyFile(new Uint8Array(bytes))
    if ('refused' in file) {
      refused.push({ name: att.name, reason: file.refused })
      continue
    }
    if (!isAdmitted(file.kind)) {
      refused.push({ name: att.name, reason: NOT_READ_YET })
      continue
    }
    if (files.length >= maxCount) {
      refused.push({
        name: att.name,
        reason: `Only ${maxCount} files are taken from one email. Send the rest in another.`,
      })
      continue
    }
    files.push({ name: att.name, type: file.mime, bytes })
  }

  const text = email.text ?? ''
  if (FIGURE.test(text) && files.length < maxCount) files.push(asEmail(email))

  if (files.length === 0 && refused.length === 0) {
    refused.push({
      name: oneLine(email.subject) || 'An email',
      reason: 'The email had no file Arbor reads, and its text holds no figures.',
    })
  }
  return { files, refused }
}
