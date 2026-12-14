// Refocus 4G.3: webhooks had no tests. What they promise: an event goes only to
// the receiving organisation's own active subscriptions that asked for it, and
// carries only what that organisation may see.
const subs: { id: string; events: unknown }[] = []
const queried: unknown[] = []
jest.mock('@/lib/prisma', () => ({
  prisma: {
    webhookSubscription: {
      findMany: async (a: unknown) => {
        queried.push(a)
        return subs
      },
    },
  },
}))
const sent: unknown[] = []
jest.mock('@/inngest/client', () => ({ inngest: { send: async (e: unknown) => sent.push(e) } }))
jest.mock('@/lib/log', () => ({ logError: jest.fn() }))

import { dispatchWebhook, WEBHOOK_EVENTS } from '../dispatch'

beforeEach(() => {
  subs.length = 0
  queried.length = 0
  sent.length = 0
})

it('goes to the organisation’s active subscriptions that asked for the event, and no other', async () => {
  subs.push({ id: 's1', events: ['DOCUMENT_SAVED'] }, { id: 's2', events: ['RECORD_CERTIFIED'] })
  await dispatchWebhook('entity-1', 'document.saved', { documentId: 'd1' })
  expect(queried[0]).toEqual({
    where: { entityId: 'entity-1', isActive: true },
    select: { id: true, events: true },
  })
  expect(sent).toEqual([
    [
      {
        name: 'webhook/deliver',
        data: {
          subscriptionId: 's1',
          payload: { event: 'document.saved', documentId: 'd1', occurredAt: expect.any(String) },
        },
      },
    ],
  ])
})

it('sends nothing when no subscription asked', async () => {
  subs.push({ id: 's1', events: ['ACCESS_GRANTED'] })
  await dispatchWebhook('entity-1', 'document.read', { documentId: 'd1' })
  expect(sent).toEqual([])
})

it('never throws into the work that raised the event', async () => {
  const { prisma } = jest.requireMock('@/lib/prisma') as {
    prisma: { webhookSubscription: { findMany: jest.Mock | unknown } }
  }
  const original = prisma.webhookSubscription.findMany
  prisma.webhookSubscription.findMany = async () => {
    throw new Error('db down')
  }
  await expect(dispatchWebhook('entity-1', 'document.failed', { documentId: 'd1' })).resolves.toBeUndefined()
  prisma.webhookSubscription.findMany = original
})

it('names every event a subscription can ask for', () => {
  expect(WEBHOOK_EVENTS.map(e => e.value)).toEqual([
    'RECORD_CERTIFIED',
    'RECORD_SUPERSEDED',
    'ACCESS_GRANTED',
    'ACCESS_REVOKED',
    'DOCUMENT_READ',
    'DOCUMENT_NEEDS_REVIEW',
    'DOCUMENT_SAVED',
    'DOCUMENT_FAILED',
  ])
})
