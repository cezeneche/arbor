// What the upload routes say when they refuse a file. One copy, so the ordinary
// route and the direct-upload routes cannot drift apart.

import { DOCUMENT_MAX_BYTES } from '@/lib/constants'

const MAX_MB = Math.round(DOCUMENT_MAX_BYTES / (1024 * 1024))

export const TOO_LARGE_MESSAGE = `This file is larger than ${MAX_MB} MB. Split it into smaller files, or scan it at a lower resolution.`
export const UNSUPPORTED_TYPE_MESSAGE =
  'arbor reads PDFs, photos and scans (JPEG, PNG, HEIC, TIFF), spreadsheets (Excel, OpenDocument, CSV), XML, JSON, EDI and dBase exports, Word documents, text files and saved emails. Save the document in one of those formats and upload it again.'
export const MISMATCHED_CONTENT_MESSAGE =
  'This file is not what its name says it is. Save it again as a PDF, photo, spreadsheet, export, Word document, text file or saved email and upload it.'
