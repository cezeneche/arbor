import { getSupabaseAdmin, DOCUMENTS_BUCKET } from './supabase-admin'
import { toStoragePath } from './storage-path'
import { classifyFile, type FileKind } from './upload/file-kinds'

/** A PDF or picture goes to the model path when AI is on; anything else is read as text. */
type ReadMediaType = 'application/pdf' | 'image/jpeg' | 'image/png' | (string & {})

/** The kinds the extraction pipeline reads from storage today; 4B adds more. */
const READ_AS: ReadonlySet<FileKind> = new Set<FileKind>([
  'pdf',
  'jpeg',
  'png',
  'heic',
  'tiff',
  'docx',
  'txt',
  'eml',
  'xlsx',
  'xls',
  'ods',
  'csv',
  'xml',
  'json',
  'edi',
  'dbf',
])

export async function fetchDocumentAsBase64(storedPath: string): Promise<{
  base64: string
  mediaType: ReadMediaType
}> {
  const supabase = getSupabaseAdmin()
  const path = toStoragePath(storedPath)

  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).download(path)
  if (error || !data) throw new Error(`Failed to fetch document: ${error?.message ?? 'empty response'}`)

  const bytes = new Uint8Array(await data.arrayBuffer())
  // The bytes decide (refocus 4B.2). The stored content type is what the
  // uploader declared, and an unknown one used to be read as a JPEG.
  const file = classifyFile(bytes)
  if (!('kind' in file) || !READ_AS.has(file.kind)) {
    throw new Error('This stored file is not a kind of file Arbor reads yet.')
  }
  return { base64: Buffer.from(bytes).toString('base64'), mediaType: file.mime as ReadMediaType }
}

/** A stored file's bytes, for serving it back to its owner. */
export async function fetchDocumentBytes(storedPath: string): Promise<Buffer> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).download(toStoragePath(storedPath))
  if (error || !data) throw new Error(`Failed to fetch document: ${error?.message ?? 'empty response'}`)
  return Buffer.from(await data.arrayBuffer())
}
