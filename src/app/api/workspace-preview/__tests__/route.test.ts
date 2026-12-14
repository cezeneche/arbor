// Refocus 4H (O7): the new workspace is previewed by the owner before anyone
// else sees it. Only a platform operator can turn the preview on, for themself.
import { NextRequest } from 'next/server'

const user = { value: { id: 'u1', entityId: 'e1' } as Record<string, unknown> }
const operator = { value: true }
jest.mock('@/lib/auth-helpers', () => ({
  requireAuth: async () => ({ session: { user: user.value }, response: null }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: async () => ({ isPlatformAdmin: operator.value }) } },
}))

import { POST } from '../route'

const post = (on: unknown) =>
  POST(
    new NextRequest('http://arbor.test/api/workspace-preview', {
      method: 'POST',
      body: JSON.stringify({ on }),
    }),
  )

beforeEach(() => {
  operator.value = true
})

it('an operator turns it on, for their own browser only', async () => {
  const res = await post(true)
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie') ?? ''
  expect(cookie).toMatch(/arbor_workspace_preview=on/)
  expect(cookie).toMatch(/HttpOnly/i)
  expect(cookie).toMatch(/SameSite=lax/i)
})

it('and off again', async () => {
  const cookie = (await post(false)).headers.get('set-cookie') ?? ''
  expect(cookie).toMatch(/arbor_workspace_preview=;|Max-Age=0|Expires=Thu, 01 Jan 1970/i)
})

it('anyone else is refused', async () => {
  operator.value = false
  expect((await post(true)).status).toBe(403)
})

it('a body that is not on or off is refused', async () => {
  expect((await post('yes')).status).toBe(400)
})
