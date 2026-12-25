import { inngest } from '@/inngest/client'
import { prisma } from '@/lib/prisma'
import { readStoredDocument } from '@/lib/storage'
import { earlierCopy } from '@/lib/document-quota'
import { fillContentHashes } from '@/lib/upload/fill-hashes'

// Fingerprints for documents uploaded before arbor kept them (refocus 4E.9), so
// a repeated file is noticed whenever it was uploaded. A small batch each hour;
// once every document has one, each run is a single empty query.
const BATCH = 10

export const fillContentHashesFunction = inngest.createFunction(
  { id: 'fill-content-hashes', concurrency: { limit: 1 }, triggers: [{ cron: '23 * * * *' }] },
  async ({ step }) =>
    step.run('fill-a-batch', () =>
      fillContentHashes(
        {
          pending: take =>
            prisma.document.findMany({
              where: { contentHash: null },
              orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
              take,
              select: { id: true, entityId: true, blobUrl: true, submittedAt: true },
            }),
          read: async path => (await readStoredDocument(path))?.bytes ?? null,
          earlier: (entityId, hash, before) => earlierCopy(prisma, entityId, hash, before),
          save: async (id, contentHash, repeatOf) => {
            await prisma.document.update({ where: { id }, data: { contentHash, repeatOf } })
          },
        },
        BATCH,
      ),
    ),
)
