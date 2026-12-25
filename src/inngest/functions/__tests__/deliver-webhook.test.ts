// Refocus 4G.3: a delivery is signed with the subscription's secret; a refusal
// by the endpoint is retried; a destination policy forbids is not; and when
// every retry has failed, the subscription says so and the failure is reported.
jest.mock('@/inngest/client', () => ({
  inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) },
}))
const sub = { value: null as Record<string, unknown> | null }
const updates: { where: unknown; data: Record<string, unknown> }[] = []
jest.mock('@/lib/prisma', () => ({
  prisma: {
    webhookSubscription: {
      findUnique: async () => sub.value,
      update: async (a: { where: unknown; data: Record<string, unknown> }) => {
        updates.push(a)
        return {}
      },
    },
  },
}))
jest.mock('@/lib/crypto/credential-encryption', () => ({ decryptSecret: () => 'whsec_test' }))
const reported: unknown[] = []
jest.mock('@/lib/log', () => ({ logError: (...a: unknown[]) => reported.push(a) }))
const fetches: { url: string; init: { headers: Record<string, string>; body: string } }[] = []
const reply = { value: { ok: true, status: 200 } as { ok: boolean; status: number } | Error }
jest.mock('@/lib/net/safe-fetch', () => {
  class OutboundRequestError extends Error {
    constructor(readonly reason: string) {
      super(reason)
    }
  }
  return {
    OutboundRequestError,
    safeFetch: async (url: string, init: { headers: Record<string, string>; body: string }) => {
      fetches.push({ url, init })
      if (reply.value instanceof Error) throw reply.value
      return reply.value
    },
  }
})

import { createHmac } from 'node:crypto'
import { deliverWebhookFunction } from '../deliver-webhook'

const fn = deliverWebhookFunction as unknown as {
  config: { retries: number; onFailure: (a: unknown) => Promise<void> }
  handler: (a: unknown) => Promise<unknown>
}
const payload = { event: 'document.saved', documentId: 'd1', occurredAt: '2026-12-14T00:00:00Z' }
const run = () =>
  fn.handler({
    event: { data: { subscriptionId: 's1', payload } },
    step: { run: async (_: string, f: () => unknown) => f() },
  })

beforeEach(() => {
  sub.value = { id: 's1', url: 'https://hooks.example/arbor', isActive: true, secretEncrypted: 'x' }
  updates.length = 0
  fetches.length = 0
  reported.length = 0
  reply.value = { ok: true, status: 200 }
})

it('signs the body with the subscription secret and records the delivery', async () => {
  expect(await run()).toEqual({ delivered: true, status: '200' })
  const body = JSON.stringify(payload)
  expect(fetches[0].init.body).toBe(body)
  expect(fetches[0].init.headers['x-arbor-signature']).toBe(
    'sha256=' + createHmac('sha256', 'whsec_test').update(body).digest('hex'),
  )
  expect(updates.at(-1)!.data).toMatchObject({ lastDeliveryStatus: '200' })
})

it('a refusal by the endpoint throws, so the delivery is retried', async () => {
  reply.value = { ok: false, status: 500 }
  await expect(run()).rejects.toThrow('Webhook endpoint returned 500')
  expect(updates.at(-1)!.data).toMatchObject({ lastDeliveryStatus: 'Webhook endpoint returned 500' })
  expect(fn.config.retries).toBeGreaterThanOrEqual(3)
})

it('a destination that policy forbids is not retried', async () => {
  const { OutboundRequestError } = jest.requireMock('@/lib/net/safe-fetch') as {
    OutboundRequestError: new (r: string) => Error
  }
  reply.value = new OutboundRequestError('private address')
  expect(await run()).toEqual({ delivered: false, reason: 'private address' })
})

it('an inactive or removed subscription is skipped', async () => {
  sub.value = { ...sub.value!, isActive: false }
  expect(await run()).toEqual({ skipped: true })
  expect(fetches).toHaveLength(0)
})

it('after the last retry, the subscription says it failed and the failure is reported', async () => {
  await fn.config.onFailure({
    event: { data: { event: { data: { subscriptionId: 's1', payload } } } },
    error: new Error('Webhook endpoint returned 503'),
  })
  expect(updates.at(-1)).toEqual({
    where: { id: 's1' },
    data: {
      lastDeliveryAt: expect.any(Date),
      lastDeliveryStatus: 'Failed after every retry: Webhook endpoint returned 503',
    },
  })
  expect(reported).toHaveLength(1)
})
