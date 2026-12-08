import { NextRequest } from 'next/server'

// Refocus 2.5: data requests by email belong to the parked buyer network. A
// requests-<token>@ email is accepted (so the provider stops retrying) but no
// job is started, because none would run; it says so in the response. Upload
// emails, which bring documents in, are unchanged.

const send = jest.fn()
jest.mock('@/inngest/client', () => ({ inngest: { send: (...a: unknown[]) => send(...a) } }))
jest.mock('@/lib/webhooks/verify-signature', () => ({ verifyTimestampedBodyHmac: () => true }))
jest.mock('@/lib/rate-limit', () => ({ claimOnce: async () => true }))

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
