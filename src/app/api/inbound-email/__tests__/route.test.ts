import { NextRequest } from 'next/server'

// Refocus 2.5: data requests by email belong to the parked buyer network. A
// requests-<token>@ email is accepted (so the provider stops retrying) but no
// job is started, because none would run; it says so in the response. Upload
// emails, which bring documents in, are unchanged.

const send = jest.fn()
jest.mock('@/inngest/client', () => ({ inngest: { send: (...a: unknown[]) => send(...a) } }))
jest.mock('@/lib/webhooks/verify-signature', () => ({ verifyTimestampedBodyHmac: () => true }))
const released = jest.fn()
jest.mock('@/lib/rate-limit', () => ({
  claimOnce: async () => true,
  releaseOnce: async (k: string) => released(k),
}))
const entity = { value: { id: 'entity-1' } as { id: string } | null }
jest.mock('@/lib/prisma', () => ({ prisma: { entity: { findUnique: async () => entity.value } } }))
const stored: string[] = []
const removed: string[] = []
const storeFails = { value: false }
jest.mock('@/lib/storage', () => ({
  storeDocumentBytes: async (_b: Buffer, entityId: string, type: string) => {
    if (storeFails.value) throw new Error('storage down')
    const url = `${entityId}/f${stored.length}.${type === 'application/pdf' ? 'pdf' : 'eml'}`
    stored.push(url)
    return { url, pathname: url }
  },
  removeStoredDocument: async (p: string) => {
    removed.push(p)
  },
}))

import { POST } from '../route'

const post = (body: object) =>
  POST(
    new NextRequest('https://arbor.test/api/inbound-email', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'x-inbound-timestamp': '1', 'x-inbound-signature': 'sig' },
    }),
  )

beforeEach(() => {
  send.mockReset()
  released.mockReset()
  entity.value = { id: 'entity-1' }
  stored.length = 0
  removed.length = 0
  storeFails.value = false
  process.env.INBOUND_EMAIL_WEBHOOK_SECRET = 'secret'
  delete process.env.ARBOR_FEATURES_ON
})

it('accepts a request email while the buyer network is parked, and starts nothing', async () => {
  const res = await post({
    to: 'requests-abc123@arbor.io',
    fromEmail: 'buyer@example.com',
    text: 'Need Q3 energy',
  })
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ ok: true, switchedOff: 'buyer-network' })
  expect(send).not.toHaveBeenCalled()
})

it('starts the request job when the buyer network is switched on', async () => {
  process.env.ARBOR_FEATURES_ON = 'buyer-network'
  await post({ to: 'requests-abc123@arbor.io', fromEmail: 'buyer@example.com', text: 'Need Q3 energy' })
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ name: 'request/inbound' }))
})

it('still turns upload emails into documents', async () => {
  const attachment = { name: 'bill.pdf', contentType: 'application/pdf', contentBase64: 'JVBERi0=' }
  await post({ to: 'upload-abc123@arbor.io', attachments: [attachment] })
  expect(send).toHaveBeenCalledWith(expect.objectContaining({ name: 'email/inbound' }))
})

// refocus 4E.12
describe('upload emails', () => {
  const pdf = { name: 'bill.pdf', contentType: 'application/pdf', contentBase64: 'JVBERi0xLjcK' }
  const exe = { name: 'setup.exe', contentType: 'application/pdf', contentBase64: 'TVqQAAMA' }

  it('stores the files first and sends only where they are, with what was left out', async () => {
    const res = await post({
      to: 'upload-abc123@arbor.io',
      fromEmail: 'despatch@borusan.example',
      subject: 'shipment 88402',
      text: 'loaded today: 14.2 tonnes of tube',
      attachments: [pdf, exe],
    })
    expect(res.status).toBe(200)
    expect(stored).toEqual(['entity-1/f0.pdf', 'entity-1/f1.eml'])
    const data = send.mock.calls[0][0].data
    expect(data).toMatchObject({
      entityId: 'entity-1',
      fromEmail: 'despatch@borusan.example',
      subject: 'shipment 88402',
      files: [
        { path: 'entity-1/f0.pdf', name: 'bill.pdf', type: 'application/pdf' },
        { path: 'entity-1/f1.eml', name: 'shipment 88402.eml', type: 'message/rfc822' },
      ],
      refused: [{ name: 'setup.exe', reason: expect.stringMatching(/program/i) }],
    })
    expect(data.files[0].contentHash).toMatch(/^[0-9a-f]{64}$/)
    // No file bytes travel in the event.
    expect(JSON.stringify(data)).not.toContain('JVBERi0xLjcK')
  })

  it('an email with only a covering note is still reported, not dropped', async () => {
    await post({ to: 'upload-abc123@arbor.io', subject: 'Hello', text: 'Thanks, John' })
    expect(send.mock.calls[0][0].data).toMatchObject({
      files: [],
      refused: [{ name: 'Hello', reason: expect.any(String) }],
    })
  })

  it('an unknown address stores nothing and starts nothing', async () => {
    entity.value = null
    const res = await post({ to: 'upload-nobody@arbor.io', attachments: [pdf] })
    expect(res.status).toBe(200)
    expect(stored).toEqual([])
    expect(send).not.toHaveBeenCalled()
  })

  it('when storing or queueing fails, removes what was stored and asks the provider to retry', async () => {
    send.mockRejectedValueOnce(new Error('queue down'))
    const res = await post({ to: 'upload-abc123@arbor.io', attachments: [pdf] })
    expect(res.status).toBe(503)
    expect(removed).toEqual(['entity-1/f0.pdf'])
    expect(released).toHaveBeenCalled()

    storeFails.value = true
    expect((await post({ to: 'upload-abc123@arbor.io', attachments: [pdf] })).status).toBe(503)
  })
})
