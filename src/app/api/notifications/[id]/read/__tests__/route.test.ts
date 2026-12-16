// Refocus 4E.12: a notice about an email is put away once read, for this
// organisation only.
import { NextRequest } from 'next/server'

const updates: unknown[] = []
const count = { value: 1 }
jest.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/prisma', () => ({
  prisma: {
    notification: {
      updateMany: async (a: unknown) => {
        updates.push(a)
        return { count: count.value }
      },
    },
  },
}))

import { POST } from '../route'

const read = () =>
  POST(new NextRequest('http://arbor.test/x', { method: 'POST' }), { params: Promise.resolve({ id: 'n-1' }) })

beforeEach(() => {
  updates.length = 0
  count.value = 1
})

it("marks the organisation's own notice read", async () => {
  expect((await read()).status).toBe(200)
  expect(updates[0]).toEqual({
    where: { id: 'n-1', entityId: 'entity-1', readAt: null },
    data: { readAt: expect.any(Date) },
  })
})

it("another organisation's notice, or one already read, is not found", async () => {
  count.value = 0
  expect((await read()).status).toBe(404)
})
