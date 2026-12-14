// A file's fingerprint: the SHA-256 of its bytes, as hex (refocus 4E.9).
// Two files with the same fingerprint are the same file, whatever they are called.
import { createHash } from 'node:crypto'

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}
