/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles stand in for Prisma's generic argument types */
import { createAccount, EmailTakenError } from '../create-account'

process.env.AUDIT_CHAIN_SECRET = 'test-secret-for-audit-chain'

// Signup creates an organisation and its first user. They used to be two
// separate writes: a failure between them, or two signups racing for one email
// (both passed the "is this email free" check), left an organisation with no
// user — unreachable, and holding its name.

function fakeDb(opts: { emails?: string[]; failUserCreate?: boolean } = {}) {
  const entities: any[] = []
  const users: any[] = []
  const auditEntries: any[] = []
  const emails = new Set(opts.emails ?? [])
  const tx = {
    auditEntry: {
      findFirst: jest.fn(async ({ where }: any) => {
        const own = auditEntries.filter(a => a.entityId === where.entityId)
        return own.length ? own[own.length - 1] : null
      }),
      create: jest.fn(async ({ data }: any) => {
        auditEntries.push(data)
        return data
      }),
    },
    entity: {
      create: jest.fn(async ({ data }: any) => {
        const e = { id: `ent-${entities.length + 1}`, ...data }
        entities.push(e)
        return e
      }),
    },
    user: {
      create: jest.fn(async ({ data }: any) => {
        if (opts.failUserCreate) throw new Error('connection reset')
        if (emails.has(data.email))
          throw Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['email'] } })
        emails.add(data.email)
        const u = { id: `user-${users.length + 1}`, ...data }
        users.push(u)
        return u
      }),
    },
  }
  return {
    entities,
    users,
    auditEntries,
    // A transaction commits everything or nothing.
    $transaction: async (fn: any) => {
      const before = [entities.length, users.length, auditEntries.length]
      try {
        return await fn(tx)
      } catch (e) {
        entities.length = before[0]
        users.length = before[1]
        auditEntries.length = before[2]
        throw e
      }
    },
  }
}

const input = {
  companyName: 'Acme Steel',
  sector: 'steel',
  country: 'GB',
  entityType: 'SUPPLIER' as const,
  name: 'Ada',
  email: 'ada@acme.test',
  passwordHash: 'hash',
  termsVersion: 'terms-2026-06-01',
}

describe('createAccount', () => {
  it('creates the organisation and its admin together', async () => {
    const db = fakeDb()
    await createAccount(db as never, input)
    expect(db.entities).toHaveLength(1)
    expect(db.users[0]).toMatchObject({ email: 'ada@acme.test', role: 'ADMIN', entityId: db.entities[0].id })
  })

  it('leaves no organisation behind when the user cannot be created', async () => {
    const db = fakeDb({ failUserCreate: true })
    await expect(createAccount(db as never, input)).rejects.toThrow('connection reset')
    expect(db.entities).toHaveLength(0)
  })

  it('reports a taken email as such, and leaves no organisation behind', async () => {
    const db = fakeDb({ emails: ['ada@acme.test'] })
    await expect(createAccount(db as never, input)).rejects.toBeInstanceOf(EmailTakenError)
    expect(db.entities).toHaveLength(0)
  })
})

describe('createAccount and the onboarding acknowledgement (PRD §23.3)', () => {
  // The acknowledgement is recorded in the audit chain. Signup used to check the
  // terms box in the browser only; the server never knew it had been agreed to.
  it("records the acknowledgement as the first entry in the organisation's chain", async () => {
    const db = fakeDb()
    await createAccount(db as never, input)
    expect(db.auditEntries).toHaveLength(1)
    const [entry] = db.auditEntries
    expect(entry).toMatchObject({
      entityId: db.entities[0].id,
      eventType: 'TERMS_ACKNOWLEDGED',
      previousHash: null,
      sequence: 1,
    })
    // 'consent_' marks a synthetic entry, which chain verification does not look up as a record.
    expect(entry.recordId.startsWith('consent_')).toBe(true)
    expect(entry.payload.submittedById).toBe(db.users[0].id)
    expect(entry.payload.sourceText).toContain('It does not check whether your documents are accurate')
    expect(entry.payload.sourceText).toContain('terms-2026-06-01')
  })

  it('writes no acknowledgement for an account that was not created', async () => {
    const db = fakeDb({ failUserCreate: true })
    await expect(createAccount(db as never, input)).rejects.toThrow()
    expect(db.auditEntries).toHaveLength(0)
  })
})
