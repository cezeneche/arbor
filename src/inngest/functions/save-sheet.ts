// Saves a spreadsheet's rows in batches that can resume (refocus 4B.7).
//
// A document is confirmed in one transaction, and a large sheet cannot be:
// thousands of rows, each an event with its facts and figures. So the rows are
// written in batches of SAVE_BATCH, each its own serializable transaction and
// its own Inngest step. A batch that fails rolls back whole; the step is
// retried, and a row already saved is skipped, so no row is saved twice. The
// document stays waiting for review until the last batch is in, so a partly
// saved sheet never looks complete.
import { NonRetriableError } from 'inngest'
import { inngest } from '@/inngest/client'
import { prisma } from '@/lib/prisma'
import { fetchDocumentAsBase64 } from '@/lib/storage-retrieval'
import { runSerializable } from '@/lib/layer2/serializable'
import { planSheetRows, SheetOverCapacity, writeSheetBatch } from '@/lib/layer2/sheet-save'
import { sheetRowsFor, tableKindOfFile, type ConfirmedMapping } from '@/lib/sheets/read-sheet'
import { logError } from '@/lib/log'
import { dispatchWebhook } from '@/lib/webhooks/dispatch'

export const SAVE_BATCH = 200
/** A batch writes hundreds of rows: more than Prisma's 5-second default. */
export const SAVE_BATCH_TIMEOUT_MS = 120_000

export interface SaveSheetRequest {
  documentId: string
  entityId: string
  userId: string
  sheet: string
  mapping: ConfirmedMapping['columns']
  keepRepeats: number[]
}

/** The planned rows, read again from the stored file: each step works from the file. */
async function plannedRows(d: SaveSheetRequest) {
  const doc = await prisma.document.findUniqueOrThrow({ where: { id: d.documentId } })
  const { base64, mediaType } = await fetchDocumentAsBase64(doc.blobUrl)
  const bytes = new Uint8Array(Buffer.from(base64, 'base64'))
  const kind = tableKindOfFile(mediaType, bytes)
  if (!kind) throw new NonRetriableError('This document is not a spreadsheet.')
  const rows = sheetRowsFor(bytes, kind, d.sheet, { columns: d.mapping }, d.keepRepeats)
  if ('unreadable' in rows) throw new NonRetriableError(rows.unreadable)
  return planSheetRows({
    documentType: doc.documentType,
    documentId: d.documentId,
    sheet: d.sheet,
    rows: rows.rows,
  }).planned
}

export const saveSheetFunction = inngest.createFunction(
  {
    id: 'save-sheet',
    retries: 3,
    // One save per document at a time; different documents run side by side.
    concurrency: { limit: 1, key: 'event.data.documentId' },
    triggers: [{ event: 'sheet/save.requested' }],
    onFailure: async ({ event, error }) => {
      const d = (event.data?.event?.data ?? {}) as Partial<SaveSheetRequest>
      logError('save-sheet: gave up', error, { documentId: d.documentId })
      if (d.entityId && d.documentId) {
        await dispatchWebhook(d.entityId, 'document.failed', {
          documentId: d.documentId,
          reason: 'not_saved',
        })
      }
    },
  },
  async ({ event, step }) => {
    const d = event.data as SaveSheetRequest

    const total = await step.run('plan', async () => (await plannedRows(d)).length)

    let saved = 0
    for (let b = 0; b * SAVE_BATCH < total; b++) {
      saved += await step.run(`batch-${b}`, async () => {
        const rows = (await plannedRows(d)).slice(b * SAVE_BATCH, (b + 1) * SAVE_BATCH)
        try {
          return await runSerializable(
            tx =>
              writeSheetBatch(tx, { entityId: d.entityId, documentId: d.documentId, userId: d.userId, rows }),
            { timeoutMs: SAVE_BATCH_TIMEOUT_MS },
          )
        } catch (e) {
          if (e instanceof SheetOverCapacity) throw new NonRetriableError(e.message)
          throw e
        }
      })
    }

    // Complete only now: every batch is in.
    await step.run('finish', async () => {
      await prisma.document.updateMany({
        where: { id: d.documentId, status: { not: 'WITHDRAWN' } },
        data: { status: 'ACCEPTED' },
      })
    })
    // The organisation's own webhooks (refocus 4G.3): ids and counts, no values.
    await step.run('webhook-document.saved', () =>
      dispatchWebhook(d.entityId, 'document.saved', {
        documentId: d.documentId,
        trustTier: 'B',
        recordCount: saved,
      }),
    )
    return { total, saved }
  },
)
