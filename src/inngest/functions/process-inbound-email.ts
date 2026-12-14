import { inngest } from '@/inngest/client'
import { prisma } from '@/lib/prisma'
import { getSystemUser } from '@/lib/layer2/system-actor'
import { removeStoredDocument } from '@/lib/storage'
import { createDocumentWithinQuota, UploadQuotaError } from '@/lib/document-quota'
import { sendNotification } from '@/lib/notifications'
import type { LeftOut } from '@/lib/upload/inbound-email'

// What an email brought in becomes documents (refocus 4E.12). The webhook has
// already judged and stored the files (src/app/api/inbound-email); here each
// becomes a Document within the upload allowance, checked for a repeat, and is
// read as "Let Arbor decide". Whatever was left out, by the email check or the
// allowance, is told to the organisation's own users, inside Arbor and by email.
// Nothing goes back to the sender: the address can be faked.
interface StoredFile {
  path: string
  name: string
  type: string
  contentHash: string
}

export const processInboundEmailFunction = inngest.createFunction(
  {
    id: 'process-inbound-email',
    retries: 2,
    concurrency: { limit: 5 },
    triggers: [{ event: 'email/inbound' }],
  },
  async ({ event, step }) => {
    const { entityId, fromEmail, subject, files, refused } = event.data as {
      entityId: string
      fromEmail?: string
      subject?: string
      files: StoredFile[]
      refused: LeftOut[]
    }

    const entity = await step.run('find-organisation', () =>
      prisma.entity.findUnique({ where: { id: entityId }, select: { id: true, legalName: true } }),
    )
    if (!entity) return { dropped: true, reason: 'organisation removed' }

    const leftOut: LeftOut[] = [...(refused ?? [])]
    let accepted = 0
    for (let i = 0; i < (files ?? []).length; i++) {
      const f = files[i]
      const outcome = await step.run(`register-${i}`, async () => {
        const systemUser = await getSystemUser(entity.id)
        try {
          // The same allowance as an upload; nobody to ask about a repeat, so
          // it is kept and marked (refocus 4E.9), and the review page says so.
          const doc = await createDocumentWithinQuota(
            {
              entityId: entity.id,
              fileName: f.name,
              fileType: f.type,
              documentType: 'OTHER',
              blobUrl: f.path,
              submittedById: systemUser.id,
              status: 'PENDING',
            },
            {},
            { contentHash: f.contentHash, allowRepeat: true },
          )
          return { documentId: doc.id }
        } catch (e) {
          if (!(e instanceof UploadQuotaError)) throw e
          await removeStoredDocument(f.path).catch(() => {})
          return { refused: e.message }
        }
      })
      if ('refused' in outcome) {
        leftOut.push({ name: f.name, reason: outcome.refused })
        continue
      }
      accepted++
      await step.sendEvent(`read-${i}`, {
        name: 'document/uploaded',
        data: {
          documentId: outcome.documentId,
          entityId: entity.id,
          entityName: entity.legalName,
          documentType: 'OTHER',
        },
      })
    }

    if (leftOut.length > 0) {
      await step.run('tell-the-organisation', () =>
        sendNotification({
          entityId: entity.id,
          type: 'EMAIL_NOT_ACCEPTED',
          payload: { fromEmail: fromEmail ?? null, subject: subject ?? null, accepted, leftOut },
        }),
      )
    }

    return { entityId: entity.id, documentsCreated: accepted, leftOut: leftOut.length }
  },
)
