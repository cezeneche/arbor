// Refocus 4G.1: a share is issued with the records its package covers and the
// typed facts that went out with them, both frozen.
import { NextRequest } from 'next/server'

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'u1', entityId: 'e1' } }, response: null }),
  requireAuth: async () => ({ session: { user: { id: 'u1', entityId: 'e1' } }, response: null }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/audit-package/assemble', () => ({
  assembleAuditPackage: async () => ({
    package: {
      packageIntegrityHash: 'hash-1',
      dataRecords: [{ id: 'r1' }, { id: 'r2' }],
      facts: [{ id: 'f1' }, { id: 'f2' }],
    },
  }),
}))
const created: { data: Record<string, unknown> }[] = []
jest.mock('@/lib/prisma', () => ({
  prisma: {
    sharedExport: {
      create: async (a: { data: Record<string, unknown> }) => {
        created.push(a)
        return { id: 's1', packageHash: a.data.packageHash }
      },
    },
  },
}))

import { POST } from '../route'

it('freezes the records and the facts the share was issued with', async () => {
  const res = await POST(new NextRequest('http://arbor.test/api/shares', { method: 'POST', body: '{}' }))
  expect(res.status).toBe(201)
  expect(created[0].data).toMatchObject({ isSnapshot: true, recordIds: ['r1', 'r2'], factIds: ['f1', 'f2'] })
})
