/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles stand in for Prisma's generic argument types */
import { createDocumentWithinQuota, RepeatedFile, UploadQuotaError } from '../document-quota'

// The monthly upload cap was counted, then the document created in a separate
// statement — so two uploads at once could both see room for the last slot.
// The count and the create now share one serializable transaction.

function fakeClient(opts: { tier: string; uploadsThisMonth: number }) {
  const created: any[] = []
  const tx = {
    entity: { findUnique: jest.fn(async () => ({ planTier: opts.tier })) },
    document: {
      // The organisation's earlier documents with a given fingerprint (refocus 4E.9).
      findFirst: jest.fn(
        async ({ where }: any) =>
          created.find(d => d.entityId === where.entityId && d.contentHash === where.contentHash) ?? null,
      ),
      count: jest.fn(async () => opts.uploadsThisMonth + created.length),
      create: jest.fn(async ({ data }: any) => {
        const d = { id: `doc-${created.length + 1}`, ...data }
        created.push(d)
        return d
      }),
    },
    dataRecord: { count: jest.fn() },
    dataRequest: { findMany: jest.fn() },
  }
  return {
    tx,
    created,
    $transaction: jest.fn(async (fn: any, options: any) => {
      expect(options).toEqual({ isolationLevel: 'Serializable' })
      return fn(tx)
    }),
  }
}

const data = {
  entityId: 'ent-1',
  fileName: 'bill.pdf',
  fileType: 'application/pdf',
  documentType: 'ELECTRICITY_BILL',
  blobUrl: 'ent-1/1.pdf',
  submittedById: 'user-1',
  status: 'PENDING',
} as const

describe('createDocumentWithinQuota', () => {
  it('creates the document when the plan has room, counting in the same transaction', async () => {
    const client = fakeClient({ tier: 'PILOT', uploadsThisMonth: 3 })
    const doc = await createDocumentWithinQuota(data as never, { client: client as never })
    expect(doc.id).toBe('doc-1')
    expect(client.$transaction).toHaveBeenCalledTimes(1)
    expect(client.tx.document.count).toHaveBeenCalled()
  })

  it('refuses the document when the plan is full, and creates nothing', async () => {
    const client = fakeClient({ tier: 'STARTER', uploadsThisMonth: 0 })
    await expect(
      createDocumentWithinQuota(data as never, { client: client as never }),
    ).rejects.toBeInstanceOf(UploadQuotaError)
    expect(client.created).toHaveLength(0)
  })
})

// Refocus 4E.9: a file the organisation already uploaded is asked about,
// never blocked; one organisation never learns another holds the same file.
describe('a repeated file', () => {
  const hash = 'a'.repeat(64)

  it('stores the fingerprint of a first upload, repeating nothing', async () => {
    const client = fakeClient({ tier: 'PILOT', uploadsThisMonth: 0 })
    const doc = await createDocumentWithinQuota(
      data as never,
      { client: client as never },
      { contentHash: hash },
    )
    expect(doc).toMatchObject({ contentHash: hash, repeatOf: null })
  })

  it('stops a second upload of the same file to ask, creating nothing', async () => {
    const client = fakeClient({ tier: 'PILOT', uploadsThisMonth: 0 })
    await createDocumentWithinQuota(data as never, { client: client as never }, { contentHash: hash })
    const err = await createDocumentWithinQuota(
      { ...data, fileName: 'bill (1).pdf' } as never,
      { client: client as never },
      { contentHash: hash },
    ).catch(e => e)
    expect(err).toBeInstanceOf(RepeatedFile)
    expect(err.earlier).toMatchObject({ id: 'doc-1', fileName: 'bill.pdf' })
    expect(client.created).toHaveLength(1)
  })

  it('saves it when the person says so, marked as a repeat of the first', async () => {
    const client = fakeClient({ tier: 'PILOT', uploadsThisMonth: 0 })
    await createDocumentWithinQuota(data as never, { client: client as never }, { contentHash: hash })
    const second = await createDocumentWithinQuota(
      data as never,
      { client: client as never },
      { contentHash: hash, allowRepeat: true },
    )
    expect(second).toMatchObject({ contentHash: hash, repeatOf: 'doc-1' })
  })

  it('compares only with the organisation’s own files', async () => {
    const client = fakeClient({ tier: 'PILOT', uploadsThisMonth: 0 })
    await createDocumentWithinQuota(data as never, { client: client as never }, { contentHash: hash })
    const other = await createDocumentWithinQuota(
      { ...data, entityId: 'ent-2' } as never,
      { client: client as never },
      { contentHash: hash },
    )
    expect(other).toMatchObject({ repeatOf: null })
  })
})
