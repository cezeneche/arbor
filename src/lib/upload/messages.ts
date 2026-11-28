// What the upload routes say when they refuse a file. One copy, so the ordinary
// route and the direct-upload routes cannot drift apart.

import { DOCUMENT_MAX_BYTES } from '@/lib/constants'

const MAX_MB = Math.round(DOCUMENT_MAX_BYTES / (1024 * 1024))

export const TOO_LARGE_MESSAGE = `This file is larger than ${MAX_MB} MB. Split it into smaller files, or scan it at a lower resolution.`
export const UNSUPPORTED_TYPE_MESSAGE =
  'Arbor reads PDF, JPEG and PNG files. Save the document in one of those formats and upload it again.'
export const MISMATCHED_CONTENT_MESSAGE =
  'This file is not a readable PDF, JPEG or PNG, although its name says it is. Save it again in one of those formats and upload it.'
