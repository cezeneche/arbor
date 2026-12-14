// Fingerprints for documents uploaded before Arbor kept them (refocus 4E.9).
//
// New uploads are fingerprinted as they arrive. Older ones are filled in here,
// a batch at a time and oldest first, so each is compared only with documents
// uploaded before it and the earliest copy is the one the others point to.
// Writes only the Document's own fingerprint and "repeat of" note; no record,
// figure or audit entry is touched.
import { sha256Hex } from './content-hash'

/** Marks a document whose stored file is gone, so it is not looked for again. Never a real SHA-256. */
export const NO_FILE = 'no-file'
export const FILL_BATCH = 25

export interface PendingDocument {
  id: string
  entityId: string
  blobUrl: string
  submittedAt: Date
}

export interface FillDeps {
  /** Documents without a fingerprint, oldest first. */
  pending(take: number): Promise<PendingDocument[]>
  /** The stored file's bytes, or null when nothing is stored there. */
  read(path: string): Promise<Uint8Array | null>
  /** The organisation's earliest other copy uploaded no later than `before`. */
  earlier(
    entityId: string,
    contentHash: string,
    before: { id: string; submittedAt: Date },
  ): Promise<{ id: string } | null>
  save(id: string, contentHash: string, repeatOf: string | null): Promise<void>
}

export async function fillContentHashes(deps: FillDeps, take = FILL_BATCH) {
  const out = { filled: 0, noFile: 0, repeats: 0 }
  for (const doc of await deps.pending(take)) {
    const bytes = await deps.read(doc.blobUrl)
    if (!bytes) {
      await deps.save(doc.id, NO_FILE, null)
      out.noFile++
      continue
    }
    const contentHash = sha256Hex(bytes)
    const earlier = await deps.earlier(doc.entityId, contentHash, doc)
    await deps.save(doc.id, contentHash, earlier?.id ?? null)
    out.filled++
    if (earlier) out.repeats++
  }
  return out
}
