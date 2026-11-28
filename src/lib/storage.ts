import { randomUUID } from 'crypto'
import { getSupabaseAdmin, DOCUMENTS_BUCKET } from './supabase-admin'
import type { SniffedType } from './upload/sniff'
import { extensionForType } from './upload/sniff'

export async function storeDocument(
  file: File,
  entityId: string,
  // The server-sniffed content type. Drives both the stored contentType and the
  // extension, so a spoofed filename/MIME can't influence the stored object.
  contentType: SniffedType,
): Promise<{ url: string; pathname: string }> {
  // UUID (not Date.now()) removes any same-millisecond collision within an entity.
  const pathname = `${entityId}/${randomUUID()}.${extensionForType(contentType)}`

  const supabase = getSupabaseAdmin()
  const { error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(pathname, file, { contentType, upsert: false })

  if (error) throw new Error(`Storage upload failed: ${error.message}`)

  return { url: pathname, pathname }
}

// Direct upload (files over 4.5 MB, which cannot pass through a Vercel Function).
// The server signs one path inside the organisation's own folder; the browser
// PUTs the file there; /finish then reads it back and judges it by its bytes.
// The extension comes from the declared type and is checked against the sniffed
// type at /finish, so a mismatched file is removed rather than registered.
export async function createDocumentUploadUrl(
  entityId: string,
  declaredType: SniffedType,
): Promise<{ path: string; signedUrl: string }> {
  const path = `${entityId}/${randomUUID()}.${extensionForType(declaredType)}`
  const { data, error } = await getSupabaseAdmin().storage.from(DOCUMENTS_BUCKET).createSignedUploadUrl(path)
  if (error || !data) throw new Error(`Storage could not sign an upload: ${error?.message ?? 'no URL'}`)
  return { path, signedUrl: data.signedUrl }
}

/** The stored file's size and first bytes, or null when nothing is stored at that path. */
export async function readStoredDocument(path: string): Promise<{ size: number; header: Uint8Array } | null> {
  const { data, error } = await getSupabaseAdmin().storage.from(DOCUMENTS_BUCKET).download(path)
  if (error || !data) {
    const status = (error as { status?: number; statusCode?: string } | null)?.status
    if (!error || status === 400 || status === 404 || /not found/i.test(error.message)) return null
    throw new Error(`Storage could not read ${path}: ${error.message}`)
  }
  return { size: data.size, header: new Uint8Array(await data.slice(0, 16).arrayBuffer()) }
}

export async function removeStoredDocument(path: string): Promise<void> {
  const { error } = await getSupabaseAdmin().storage.from(DOCUMENTS_BUCKET).remove([path])
  if (error) throw new Error(`Storage could not remove ${path}: ${error.message}`)
}

// Buffer variant of storeDocument for pipelines that already hold the raw bytes
// (email inbound, connectors) rather than a File. Same private bucket and
// server-sniffed contentType — never public blob storage.
export async function storeDocumentBytes(
  bytes: Buffer,
  entityId: string,
  contentType: SniffedType,
): Promise<{ url: string; pathname: string }> {
  const pathname = `${entityId}/${randomUUID()}.${extensionForType(contentType)}`

  const supabase = getSupabaseAdmin()
  const { error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(pathname, bytes, { contentType, upsert: false })

  if (error) throw new Error(`Storage upload failed: ${error.message}`)

  return { url: pathname, pathname }
}
