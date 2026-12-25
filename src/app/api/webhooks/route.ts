import { WEBHOOK_EVENTS, type WebhookEventValue } from '@/lib/webhooks/events'
import { NextRequest } from 'next/server'
import { getSessionUser } from '@/lib/session'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { generateWebhookSecret } from '@/lib/webhooks/signing'
import { encryptSecret } from '@/lib/crypto/credential-encryption'
import { validateOutboundUrl, OUTBOUND_URL_MESSAGES } from '@/lib/net/ssrf-guard'
import type { Prisma } from '@prisma/client'

const EVENT_VALUES = WEBHOOK_EVENTS.map(e => e.value) as [WebhookEventValue, ...WebhookEventValue[]]

const createSchema = z.object({
  url: z.string(),
  events: z.array(z.enum(EVENT_VALUES)).min(1),
})

export async function GET() {
  const { session, response } = await requireAdmin()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string

  const subs = await prisma.webhookSubscription.findMany({
    where: { entityId },
    select: {
      id: true,
      url: true,
      events: true,
      secretPrefix: true,
      isActive: true,
      createdAt: true,
      lastDeliveryAt: true,
      lastDeliveryStatus: true,
    },
    orderBy: { createdAt: 'desc' },
  })

  return ok({ subscriptions: subs })
}

export async function POST(req: NextRequest) {
  const { session, response } = await requireAdmin()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string

  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)

  // The destination is dialled by arbor's server, so it has to be somewhere a
  // tenant is entitled to reach: public https only, no private or link-local
  // address. Checked again at delivery time, because DNS can change afterwards.
  const destination = validateOutboundUrl(parsed.data.url)
  if (!destination.ok) {
    return err(OUTBOUND_URL_MESSAGES[destination.reason], 'VALIDATION_ERROR', 400)
  }

  // Generate the signing secret; show it once, store only the encrypted form.
  const secret = generateWebhookSecret()
  const sub = await prisma.webhookSubscription.create({
    data: {
      entityId,
      url: destination.url.toString(),
      events: parsed.data.events as unknown as Prisma.InputJsonValue,
      secretEncrypted: encryptSecret(secret),
      secretPrefix: secret.slice(0, 14),
    },
    select: { id: true },
  })

  return ok({ id: sub.id, signingSecret: secret, note: 'This secret will not be shown again.' }, 201)
}
