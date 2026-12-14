/**
 * Filling in fingerprints for documents uploaded before Arbor kept them
 * (refocus 4E.9). Oldest first, so each document is compared only with those
 * uploaded before it, and the earliest copy is the one the others point to.
 */
import { fillContentHashes, NO_FILE, type FillDeps, type PendingDocument } from '../fill-hashes'
import { sha256Hex } from '../content-hash'

const day = (n: number) => new Date(Date.UTC(2026, 10, n))
const A = new Uint8Array([1, 2, 3])
const B = new Uint8Array([4, 5, 6])

function world(docs: (PendingDocument & { file: Uint8Array | null; status?: string })[]) {
  const saved = new Map<string, { contentHash: string; repeatOf: string | null }>()
  const deps: FillDeps = {
    pending: async take =>
      docs
        .filter(d => !saved.has(d.id))
        .sort((x, y) => x.submittedAt.getTime() - y.submittedAt.getTime())
        .slice(0, take),
    read: async path => docs.find(d => d.blobUrl === path)!.file,
    earlier: async (entityId, hash, before) =>
      docs
        .filter(
          d =>
            d.entityId === entityId &&
            d.id !== before.id &&
            d.submittedAt <= before.submittedAt &&
            d.status !== 'WITHDRAWN' &&
            saved.get(d.id)?.contentHash === hash,
        )
        .sort((x, y) => x.submittedAt.getTime() - y.submittedAt.getTime())[0] ?? null,
    save: async (id, contentHash, repeatOf) => {
      saved.set(id, { contentHash, repeatOf })
    },
  }
  return { deps, saved }
}

const doc = (id: string, n: number, file: Uint8Array | null, entityId = 'e-1', status?: string) => ({
  id,
  entityId,
  blobUrl: `${entityId}/${id}.pdf`,
  submittedAt: day(n),
  file,
  status,
})

test('the second copy of a file points to the first', async () => {
  const { deps, saved } = world([doc('d2', 2, A), doc('d1', 1, A), doc('d3', 3, B)])
  const out = await fillContentHashes(deps)
  expect(out).toEqual({ filled: 3, noFile: 0, repeats: 1 })
  expect(saved.get('d1')).toEqual({ contentHash: sha256Hex(A), repeatOf: null })
  expect(saved.get('d2')).toEqual({ contentHash: sha256Hex(A), repeatOf: 'd1' })
  expect(saved.get('d3')!.repeatOf).toBeNull()
})

test("another organisation's copy is not compared", async () => {
  const { deps, saved } = world([doc('d1', 1, A, 'e-1'), doc('d2', 2, A, 'e-2')])
  await fillContentHashes(deps)
  expect(saved.get('d2')!.repeatOf).toBeNull()
})

test('a withdrawn copy is not pointed to', async () => {
  const { deps, saved } = world([doc('d1', 1, A, 'e-1', 'WITHDRAWN'), doc('d2', 2, A)])
  await fillContentHashes(deps)
  expect(saved.get('d2')!.repeatOf).toBeNull()
})

test('a document whose file is gone is marked, so it is not read again every run', async () => {
  const { deps, saved } = world([doc('d1', 1, null)])
  const out = await fillContentHashes(deps)
  expect(out).toEqual({ filled: 0, noFile: 1, repeats: 0 })
  expect(saved.get('d1')).toEqual({ contentHash: NO_FILE, repeatOf: null })
})

test('works through a batch at a time', async () => {
  const { deps, saved } = world([doc('d1', 1, A), doc('d2', 2, B), doc('d3', 3, A)])
  await fillContentHashes(deps, 2)
  expect([...saved.keys()]).toEqual(['d1', 'd2'])
  await fillContentHashes(deps, 2)
  expect(saved.get('d3')!.repeatOf).toBe('d1')
})
