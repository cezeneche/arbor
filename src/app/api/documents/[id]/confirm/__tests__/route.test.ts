/**
 * @jest-environment node
 */

// What the confirm route does, answer by answer. Written against the 672-line
// route before it was split (code review R4, "split it once it is covered by
// a test"), so the split had to keep every one of these passing unchanged.

import { NextRequest } from 'next/server'

type Row = Record<string, unknown>

const state = {
  document: null as Row | null,
  priors: [] as Row[], // other documents' active records, for the duplicate check
  own: [] as Row[], // this document's earlier records
  matching: [] as Row[], // what the supersede query inside the transaction finds
  claimCount: 1,
  capacity: { allowed: true } as { allowed: boolean; reason?: string },
  sameIdentity: [] as Row[], // other documents' active events with this document's identity
  parties: [] as Row[], // the organisation's own suppliers
  aliases: [] as Row[],
}

const calls = {
  written: [] as Row[],
  superseded: [] as Row[],
  withdrawn: [] as Row[],
  supersedeQueries: 0,
  enqueued: [] as Row[],
  ranHandoff: [] as string[],
  labels: [] as Row[],
  noticeScopes: [] as unknown[],
  webhooks: [] as unknown[][],
  tierInput: null as Row | null,
  events: [] as Row[],
  facts: [] as Row[],
  lines: [] as Row[],
  parties: [] as Row[],
  aliases: [] as Row[],
  sites: [] as Row[],
  products: [] as Row[],
}

let tier: 'A' | 'B' = 'B'

jest.mock('@/lib/auth-helpers', () => ({
  requireWriteAccess: async () => ({ session: { user: { id: 'user-1', entityId: 'entity-1' } } }),
}))
jest.mock('@/lib/session', () => ({ getSessionUser: (s: { user: unknown }) => s.user }))
jest.mock('@/lib/plan-guard', () => ({ assertRecordCapacity: async () => state.capacity }))
jest.mock('@/lib/validation/cross-validation', () => ({ runCrossValidation: async () => {} }))
jest.mock('@/lib/constraints/run-constraint-validation', () => ({ runConstraintValidation: async () => {} }))
jest.mock('@/lib/layer3/grant-access', () => ({ findActiveGranteeEntityIds: async () => ['buyer-1'] }))
jest.mock('@/lib/webhooks/dispatch', () => ({
  dispatchWebhook: async (...a: unknown[]) => {
    calls.webhooks.push(a)
  },
}))
jest.mock('@/lib/supersession-notice', () => ({
  notifyBuyersOfSupersession: async (_entityId: string, scopes: unknown) => {
    calls.noticeScopes.push(scopes)
  },
}))
jest.mock('@/lib/layer2/review-tier', () => ({
  reviewTier: (input: Row) => {
    calls.tierInput = input
    return tier
  },
}))
jest.mock('@/lib/layer2/record-writer', () => ({
  writeRecordWithAuditEntry: async (_tx: unknown, record: Row) => {
    calls.written.push(record)
    return { recordId: `new-${calls.written.length}` }
  },
}))
// Events and typed facts (refocus 4C.4, 4C.5): recorded, not written.
jest.mock('@/lib/layer2/typed-writer', () => ({
  ...jest.requireActual('@/lib/layer2/typed-writer'),
  writeEventWithAuditEntry: async (_tx: unknown, event: Row) => {
    calls.events.push(event)
    return { eventId: `evt-${calls.events.length}`, hash: 'h' }
  },
  writeFactWithAuditEntry: async (_tx: unknown, fact: Row) => {
    calls.facts.push(fact)
    return { factId: `fct-${calls.facts.length}`, hash: 'h' }
  },
  writeEventGroup: async (_tx: unknown, group: { records: Row[] }) => {
    calls.lines.push(group)
    return {
      eventId: `line-${calls.lines.length}`,
      factIds: [],
      recordIds: group.records.map(() => 'line-rec'),
    }
  },
}))
jest.mock('@/lib/parties/write', () => ({
  createParty: async (_tx: unknown, p: Row) => {
    calls.parties.push(p)
    return `party-${calls.parties.length}`
  },
  recordAlias: async (_tx: unknown, a: Row) => {
    calls.aliases.push(a)
    return `alias-${calls.aliases.length}`
  },
  findOrCreateSite: async (_tx: unknown, s: Row) => {
    calls.sites.push(s)
    return 'site-1'
  },
  findOrCreateProduct: async (_tx: unknown, p: Row) => {
    calls.products.push(p)
    return 'product-1'
  },
}))
jest.mock('@/lib/layer2/audit-append', () => ({
  appendAuditEntry: async (_tx: unknown, entry: Row) => {
    calls.withdrawn.push(entry)
  },
}))
jest.mock('@/lib/layer2/cbam-handoff', () => ({
  enqueueCbamHandoff: async (_tx: unknown, handoff: Row) => {
    calls.enqueued.push(handoff)
  },
  runCbamHandoff: async (documentId: string) => {
    calls.ranHandoff.push(documentId)
    return { attempted: true, caseId: 'case-1', status: 'CREATED', problems: [], needs: [] }
  },
}))

const tx = {
  document: { updateMany: async () => ({ count: state.claimCount }) },
  dataRecord: {
    findMany: async (args: { where: Row }) => {
      if (args.where.documentId) return state.own
      calls.supersedeQueries++
      return state.matching
    },
    updateMany: async (args: Row) => {
      calls.superseded.push(args)
      return { count: 1 }
    },
    update: async () => ({}),
  },
  event: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
  fact: { findMany: async () => [], update: async () => ({}) },
}

jest.mock('@/lib/prisma', () => ({
  prisma: {
    document: { findUnique: async () => state.document },
    entity: { findUnique: async () => ({ legalName: 'Acme Steel Ltd', cbamJurisdiction: 'UK' }) },
    dataRecord: { findMany: async () => state.priors },
    event: { findMany: async () => state.sameIdentity },
    party: { findMany: async () => state.parties },
    alias: { findMany: async () => state.aliases },
    groundTruthLabel: {
      createMany: async (args: { data: Row[] }) => {
        calls.labels.push(...args.data)
        return { count: args.data.length }
      },
    },
    $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
  },
}))

import { POST } from '../route'

const JAN = { periodStart: '2026-01-01T00:00:00.000Z', periodEnd: '2026-01-31T23:59:59.999Z' }
const kwh = (value = '1200') => ({
  fieldName: 'total_consumption_kwh',
  confirmedValue: value,
  confirmedUnit: 'kWh',
  domain: 'ENERGY',
  ...JAN,
})

function electricityBill(overrides: Row = {}): Row {
  return {
    id: 'doc-1',
    entityId: 'entity-1',
    documentType: 'ELECTRICITY_BILL',
    status: 'REVIEW_REQUIRED',
    autoAcceptedAt: null,
    extractionJobs: [],
    ...overrides,
  }
}

async function confirm(body: unknown) {
  const res = await POST(
    new NextRequest('http://arbor.test/api/documents/doc-1/confirm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: 'doc-1' }) },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  state.document = electricityBill()
  state.priors = []
  state.own = []
  state.matching = []
  state.claimCount = 1
  state.capacity = { allowed: true }
  for (const list of Object.values(calls)) if (Array.isArray(list)) list.length = 0
  calls.supersedeQueries = 0
  calls.tierInput = null
  calls.events = []
  calls.facts = []
  calls.lines = []
  calls.parties = []
  calls.aliases = []
  calls.sites = []
  calls.products = []
  state.parties = []
  state.aliases = []
  state.sameIdentity = []
  tier = 'B'
})

describe('refusals before anything is written', () => {
  it('refuses a body that is not a confirmation', async () => {
    expect((await confirm({ fields: [] })).body.code).toBe('VALIDATION_ERROR')
  })

  it('refuses a document that does not exist, or belongs to someone else', async () => {
    state.document = null
    expect((await confirm({ fields: [kwh()] })).status).toBe(404)
    state.document = electricityBill({ entityId: 'entity-2' })
    expect((await confirm({ fields: [kwh()] })).status).toBe(403)
  })

  it('refuses a document already confirmed by a person, or withdrawn', async () => {
    state.document = electricityBill({ status: 'ACCEPTED' })
    expect((await confirm({ fields: [kwh()] })).body.code).toBe('ALREADY_CONFIRMED')
    state.document = electricityBill({ status: 'WITHDRAWN' })
    expect((await confirm({ fields: [kwh()] })).body.code).toBe('DOCUMENT_WITHDRAWN')
  })

  // refocus 4E.11: two bills in one file never become one.
  it('refuses a file that holds several documents until a person says it is one', async () => {
    const two = {
      count: 2,
      parts: [
        { from: 1, to: 1 },
        { from: 2, to: 2 },
      ],
    }
    state.document = electricityBill({
      extractionJobs: [{ extractedFields: [], rawOutput: { severalDocuments: two } }],
    })
    const refused = await confirm({ fields: [kwh()] })
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('SEVERAL_DOCUMENTS')
    expect(refused.body.parts).toEqual(two.parts)
    expect(calls.written).toHaveLength(0)

    state.document = electricityBill({
      extractionJobs: [
        {
          extractedFields: [],
          rawOutput: {
            severalDocuments: { ...two, oneDocument: { by: 'user-1', at: '2026-12-14T10:00:00Z' } },
          },
        },
      ],
    })
    expect((await confirm({ fields: [kwh()] })).status).toBe(200)
  })

  it('reopens an auto-accepted document for its first human confirmation', async () => {
    state.document = electricityBill({ status: 'ACCEPTED', autoAcceptedAt: new Date() })
    expect((await confirm({ fields: [kwh()] })).status).toBe(200)
  })

  it('refuses a field the document type does not have, naming it', async () => {
    const { status, body } = await confirm({ fields: [{ ...kwh(), fieldName: 'shoe_size' }] })
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_VALIDATION_ERROR')
    expect(body.fields.map((f: Row) => f.fieldName)).toEqual(['shoe_size'])
  })

  it('refuses a value that does not parse', async () => {
    const { body } = await confirm({ fields: [kwh('twelve hundred')] })
    expect(body.code).toBe('FIELD_VALIDATION_ERROR')
  })

  it('refuses a CBAM document without an import date', async () => {
    state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
    const { body } = await confirm({
      fields: [
        {
          fieldName: 'lines[0].net_mass_kg',
          confirmedValue: '24500',
          confirmedUnit: 'kg',
          domain: 'LOGISTICS',
          ...JAN,
        },
      ],
    })
    expect(body.code).toBe('FIELD_VALIDATION_ERROR')
    expect(body.fields[0].problem).toBe('missing_document_date')
  })

  it('refuses a CBAM field name outside the CBAM vocabulary', async () => {
    state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
    const { body } = await confirm({
      fields: [{ fieldName: 'lines[0].shoe_size', confirmedValue: '9', domain: 'LOGISTICS', ...JAN }],
      context: [{ fieldName: 'import_date', confirmedValue: '2026-01-15' }],
    })
    expect(body.fields.map((f: Row) => f.problem)).toContain('unknown_field')
  })
})

describe('duplicates', () => {
  const existing = {
    id: 'prior-1',
    fieldName: 'total_consumption_kwh',
    domain: 'ENERGY',
    value: 4000,
    unit: 'MJ',
    periodStart: new Date(JAN.periodStart),
    periodEnd: new Date(JAN.periodEnd),
  }

  it('asks before duplicating, quoting what already exists', async () => {
    state.priors = [existing]
    const { status, body } = await confirm({ fields: [kwh()] })
    expect(status).toBe(409)
    expect(body.code).toBe('DUPLICATE_RECORDS')
    expect(body.duplicates.length).toBeGreaterThan(0)
    expect(calls.written).toEqual([])
  })

  it('replaces: supersedes the prior record and tells buyers', async () => {
    state.priors = [existing]
    state.matching = [{ id: 'prior-1' }]
    const { status } = await confirm({ fields: [kwh()], onDuplicate: 'replace' })
    expect(status).toBe(200)
    expect(calls.superseded).toEqual([
      { where: { id: { in: ['prior-1'] } }, data: { isActive: false, supersededById: 'new-1' } },
    ])
    expect(calls.noticeScopes).toEqual([
      [{ domain: 'ENERGY', periodStart: new Date(JAN.periodStart), periodEnd: new Date(JAN.periodEnd) }],
    ])
  })

  it('keeps both: writes alongside and supersedes nothing', async () => {
    state.priors = [existing]
    const { status } = await confirm({ fields: [kwh()], onDuplicate: 'keep_both' })
    expect(status).toBe(200)
    expect(calls.supersedeQueries).toBe(0)
    expect(calls.superseded).toEqual([])
    expect(calls.noticeScopes).toEqual([[]])
  })
})

describe('the transaction', () => {
  it('refuses when another confirmation claimed the document first', async () => {
    state.claimCount = 0
    const { status, body } = await confirm({ fields: [kwh()] })
    expect(status).toBe(409)
    expect(body.code).toBe('ALREADY_CONFIRMED')
  })

  it('refuses past the plan limit, with its reason', async () => {
    state.capacity = { allowed: false, reason: 'Your plan holds 100 records.' }
    const { status, body } = await confirm({ fields: [kwh()] })
    expect(status).toBe(402)
    expect(body.code).toBe('PLAN_LIMIT')
  })

  // The writer converts to SI itself (canonicaliseMeasurement): 1,200 kWh is
  // stored as 4,320 MJ. What the route owes it is the figure as confirmed.
  it('hands the writer the confirmed figure and what the document said', async () => {
    const { status, body } = await confirm({
      fields: [{ ...kwh(), sourceText: '1,200 kWh', confidenceScore: 0.97 }],
    })
    expect(status).toBe(200)
    expect(body).toEqual({ recordIds: ['new-1'], documentStatus: 'ACCEPTED' })
    expect(calls.written[0]).toMatchObject({
      entityId: 'entity-1',
      domain: 'ENERGY',
      fieldName: 'total_consumption_kwh',
      value: 1200,
      unit: 'kWh',
      originalValue: 1200,
      originalUnit: 'kWh',
      trustTier: 'B',
      extractionMethod: 'DOCUMENT_AI',
      submittedById: 'user-1',
      documentId: 'doc-1',
      sourceText: '1,200 kWh',
      confidenceScore: 0.97,
      periodStart: new Date(JAN.periodStart),
      periodEnd: new Date(JAN.periodEnd),
    })
  })

  it('withdraws an earlier record of this document whose field was cleared', async () => {
    state.own = [
      {
        id: 'own-old',
        entityId: 'entity-1',
        domain: 'ENERGY',
        fieldName: 'standing_charge',
        value: 1,
        unit: 'GBP',
        originalValue: 1,
        originalUnit: 'GBP',
        periodStart: new Date(JAN.periodStart),
        periodEnd: new Date(JAN.periodEnd),
        trustTier: 'B',
        confidenceScore: 1,
        sourceText: null,
        documentId: 'doc-1',
        extractionMethod: 'DOCUMENT_AI',
      },
    ]
    await confirm({ fields: [kwh()] })
    expect(calls.withdrawn).toEqual([
      expect.objectContaining({ recordId: 'own-old', eventType: 'WITHDRAWN' }),
    ])
  })
})

describe('trust tier', () => {
  it('decides the tier from the effective document and the organisation', async () => {
    await confirm({
      fields: [kwh()],
      context: [{ fieldName: 'account_holder_name', confirmedValue: 'Acme' }],
    })
    expect(calls.tierInput).toMatchObject({
      documentType: 'ELECTRICITY_BILL',
      cbam: false,
      hasExtraction: false,
      entityName: 'Acme Steel Ltd',
      recordPeriodEnds: [JAN.periodEnd],
    })
    expect([...(calls.tierInput!.confirmed as Map<string, string>)]).toEqual([
      ['account_holder_name', 'Acme'],
      ['total_consumption_kwh', '1200'],
    ])
  })

  it('announces Verified records to buyers who can see them', async () => {
    tier = 'A'
    await confirm({ fields: [kwh()] })
    expect(calls.written[0].trustTier).toBe('A')
    // Buyers hear only of Verified records; the saving organisation hears its
    // document was saved (refocus 4G.3).
    expect(calls.webhooks.filter(w => w[1] !== 'document.saved')).toEqual([
      [
        'buyer-1',
        'record.certified',
        {
          supplierEntityId: 'entity-1',
          domain: 'ENERGY',
          trustTier: 'A',
          periodStart: JAN.periodStart,
          periodEnd: JAN.periodEnd,
        },
      ],
    ])
  })

  it('announces nothing to buyers for Declared records', async () => {
    await confirm({ fields: [kwh()] })
    expect(calls.webhooks.filter(w => w[1] !== 'document.saved')).toEqual([])
  })

  it('tells the saving organisation its document was saved, with no values', async () => {
    await confirm({ fields: [kwh()] })
    expect(calls.webhooks).toEqual([
      [
        'entity-1',
        'document.saved',
        {
          documentId: 'doc-1',
          documentType: 'ELECTRICITY_BILL',
          trustTier: 'B',
          recordCount: expect.any(Number),
        },
      ],
    ])
  })
})

describe('after the commit', () => {
  it('records what the reviewer confirmed against what was read', async () => {
    state.document = electricityBill({
      extractionJobs: [
        {
          documentClass: 'ELECTRICITY_BILL',
          extractorVersion: 'v1',
          extractedFields: [
            {
              fieldName: 'total_consumption_kwh',
              rawValue: '1100',
              sourceText: '1,100 kWh',
              confidenceScore: 0.6,
              admissibility: 'COMPULSORY',
              flagged: true,
            },
          ],
        },
      ],
    })
    await confirm({ fields: [kwh('1200')] })
    expect(calls.labels).toEqual([
      expect.objectContaining({
        documentId: 'doc-1',
        recordId: 'new-1',
        fieldName: 'total_consumption_kwh',
        extractedValue: '1100',
        confirmedValue: '1200',
        wasCorrect: false,
      }),
    ])
  })

  it('opens the CBAM case while CBAM is on: on record inside the transaction, then run', async () => {
    process.env.ARBOR_FEATURES_ON = 'cbam'
    state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
    const { status, body } = await confirm({
      fields: [
        {
          fieldName: 'lines[0].net_mass_kg',
          confirmedValue: '24500',
          confirmedUnit: 'kg',
          domain: 'LOGISTICS',
          ...JAN,
        },
      ],
      context: [{ fieldName: 'import_date', confirmedValue: '2026-01-15' }],
    })
    expect(status).toBe(200)
    expect(calls.enqueued).toEqual([
      expect.objectContaining({ documentId: 'doc-1', entityId: 'entity-1', jurisdiction: 'UK' }),
    ])
    expect(calls.ranHandoff).toEqual(['doc-1'])
    expect(body.cbam).toEqual({ caseId: 'case-1', status: 'CREATED', problems: [], needs: [] })
    delete process.env.ARBOR_FEATURES_ON
  })

  // Refocus 2.3: CBAM is switched off. The declaration's records are saved as
  // ever, and no case is put on record or opened.
  it('saves a customs declaration without opening a case while CBAM is off', async () => {
    delete process.env.ARBOR_FEATURES_ON
    state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
    const { status, body } = await confirm({
      fields: [
        {
          fieldName: 'lines[0].net_mass_kg',
          confirmedValue: '24500',
          confirmedUnit: 'kg',
          domain: 'LOGISTICS',
          ...JAN,
        },
      ],
      context: [{ fieldName: 'import_date', confirmedValue: '2026-01-15' }],
    })
    expect(status).toBe(200)
    expect(calls.enqueued).toEqual([])
    expect(calls.ranHandoff).toEqual([])
    expect(body.cbam).toBeUndefined()
  })

  it('never supersedes a goods line by position', async () => {
    state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
    state.priors = [
      {
        id: 'other-shipment',
        fieldName: 'lines[0].net_mass_kg',
        domain: 'LOGISTICS',
        value: 1,
        unit: 'kg',
        periodStart: new Date(JAN.periodStart),
        periodEnd: new Date(JAN.periodEnd),
      },
    ]
    const { status } = await confirm({
      fields: [
        {
          fieldName: 'lines[0].net_mass_kg',
          confirmedValue: '24500',
          confirmedUnit: 'kg',
          domain: 'LOGISTICS',
          ...JAN,
        },
      ],
      context: [{ fieldName: 'import_date', confirmedValue: '2026-01-15' }],
      onDuplicate: 'replace',
    })
    expect(status).toBe(200)
    expect(calls.supersedeQueries).toBe(0)
    expect(calls.superseded).toEqual([])
  })
})

// Refocus 4A.4: a net weight above the gross weight is refused, never saved silently.
it('refuses a goods line whose net mass is above its gross mass, naming the field', async () => {
  state.document = electricityBill({ documentType: 'CUSTOMS_DECLARATION' })
  const { status, body } = await confirm({
    fields: [
      {
        fieldName: 'lines[0].net_mass_kg',
        confirmedValue: '9400',
        confirmedUnit: 'kg',
        domain: 'LOGISTICS',
        ...JAN,
      },
    ],
    context: [
      { fieldName: 'import_date', confirmedValue: '2026-01-15' },
      { fieldName: 'lines[0].gross_mass_kg', confirmedValue: '900' },
    ],
  })
  expect(status).toBe(400)
  expect(body.fields).toEqual([
    expect.objectContaining({ fieldName: 'lines[0].net_mass_kg', problem: 'net_above_gross' }),
  ])
  expect(calls.written).toEqual([])
})

// Refocus 4A.3: a document addressed to another organisation is not saved
// until the person says whether it is theirs, and the answer is on record.
describe('a document addressed to someone else', () => {
  const otherCompanys = (body: Row = {}) => ({
    fields: [kwh()],
    context: [{ fieldName: 'account_holder_name', confirmedValue: 'Northern Foundry Ltd' }],
    ...body,
  })

  it('asks whose it is, and writes nothing until answered', async () => {
    const { status, body } = await confirm(otherCompanys())
    expect(status).toBe(409)
    expect(body.code).toBe('ASK_OWNERSHIP')
    expect(body.addressedTo).toBe('Northern Foundry Ltd')
    expect(body.error).toBe('This is addressed to Northern Foundry Ltd. Is it yours?')
    expect(calls.written).toEqual([])
  })

  it('saves once the person says it is theirs, with the answer as its own audit entry', async () => {
    const { status } = await confirm(otherCompanys({ ownership: 'ours' }))
    expect(status).toBe(200)
    expect(calls.written).toHaveLength(1)
    const answer = calls.withdrawn.find(e => e.eventType === 'OWNERSHIP_CONFIRMED')
    expect(answer).toMatchObject({ entityId: 'entity-1' })
    expect(String(answer!.recordId)).toMatch(/^consent_ownership_doc-1_/)
    expect(String((answer!.payload as Row).sourceText)).toContain('Northern Foundry Ltd')
  })

  it('does not ask when the name is the organisation, however it is shortened', async () => {
    const { status } = await confirm({
      fields: [kwh()],
      context: [{ fieldName: 'account_holder_name', confirmedValue: 'ACME STEEL LIMITED' }],
    })
    expect(status).toBe(200)
  })
})

// Refocus 4C.5 and 4C.6: documents with no figure, and every other value kept.
describe('documents that hold no figure', () => {
  const certificate = (overrides: Row = {}) =>
    electricityBill({
      documentType: 'RENEWABLE_CERTIFICATE',
      extractionJobs: [
        {
          completedAt: new Date(),
          extractedFields: [
            {
              fieldName: 'certificate_number',
              rawValue: 'REGO-R0001',
              sourceText: 'No. REGO-R0001',
              confidenceScore: 0.97,
            },
            {
              fieldName: 'expiry_date',
              rawValue: '31/12/2027',
              sourceText: 'Valid to 31/12/2027',
              confidenceScore: 0.95,
            },
          ],
        },
      ],
      ...overrides,
    })
  const context = [
    { fieldName: 'certificate_number', confirmedValue: 'REGO-R0001' },
    { fieldName: 'expiry_date', confirmedValue: '31/12/2027' },
  ]

  it('saves a certificate by its values alone, as typed facts under one event', async () => {
    state.document = certificate()
    tier = 'A'
    const { status } = await confirm({ fields: [], context })
    expect(status).toBe(200)
    expect(calls.written).toEqual([])
    expect(calls.events).toEqual([
      expect.objectContaining({ kind: 'OTHER', identity: 'certificate:REGOR0001' }),
    ])
    expect(calls.facts.map(f => [f.name, f.trustTier, f.sourceText])).toEqual([
      ['certificate_number', 'A', 'No. REGO-R0001'],
      ['expiry_date', 'A', 'Valid to 31/12/2027'],
    ])
  })

  it('judges a certificate with no figure as of today, so an expired one is not Verified', async () => {
    state.document = certificate()
    const before = Date.now()
    await confirm({ fields: [], context })
    const ends = (calls.tierInput!.recordPeriodEnds as string[]).map(Date.parse)
    expect(ends).toHaveLength(1)
    expect(ends[0]).toBeGreaterThanOrEqual(before - 1000)
  })

  it('asks before saving a certificate number already saved, and keeping both makes it Declared', async () => {
    state.document = certificate()
    state.sameIdentity = [{ document: { fileName: 'rego-march.pdf' } }]
    tier = 'A'
    const asked = await confirm({ fields: [], context })
    expect(asked.status).toBe(409)
    expect(asked.body.code).toBe('DUPLICATE_RECORDS')
    expect(asked.body.duplicates).toEqual([
      expect.objectContaining({
        kind: 'document',
        fieldName: 'certificate_number',
        priorSummary: 'in rego-march.pdf',
      }),
    ])
    expect(calls.facts).toEqual([])

    const kept = await confirm({ fields: [], context, onDuplicate: 'keep_both' })
    expect(kept.status).toBe(200)
    expect(calls.facts.every(f => f.trustTier === 'B')).toBe(true)
  })

  it('refuses a confirmation with nothing in it', async () => {
    state.document = certificate()
    const { status } = await confirm({
      fields: [],
      context: [{ fieldName: 'certificate_number', confirmedValue: ' ' }],
    })
    expect(status).toBe(400)
  })

  it('keeps a bill’s meter and invoice number beside its figure, under its identified event', async () => {
    state.document = electricityBill()
    await confirm({
      fields: [kwh()],
      context: [
        { fieldName: 'meter_reference', confirmedValue: 'MPAN 1200000000001' },
        { fieldName: 'invoice_number', confirmedValue: 'SVE-778120' },
      ],
    })
    expect(calls.events[0]).toMatchObject({ kind: 'METER_PERIOD' })
    expect(calls.facts.map(f => f.name)).toEqual(['meter_reference', 'invoice_number'])
    expect(calls.written[0]).toMatchObject({ eventId: 'evt-1' })
  })
})

// Refocus 4B.8 (owner decision O4): a spreadsheet or export a company made
// itself cannot produce Verified by any route, review included.
it('never saves anything from a spreadsheet as Verified, whatever review would say', async () => {
  state.document = electricityBill({ fileType: 'text/csv' })
  tier = 'A'
  await confirm({ fields: [kwh()], context: [{ fieldName: 'invoice_number', confirmedValue: 'X1' }] })
  expect(calls.written[0]).toMatchObject({ trustTier: 'B' })
  expect(calls.facts.every(f => f.trustTier === 'B')).toBe(true)
})

// Refocus 4E.1: each line of a goods document saved as its own event.
describe('line items', () => {
  const delivery = (lines: unknown) =>
    electricityBill({
      documentType: 'DELIVERY_NOTE',
      extractionJobs: [
        {
          completedAt: new Date(),
          extractedFields: [
            {
              fieldName: 'line_items',
              rawValue: JSON.stringify(lines),
              sourceText: 'Item | Qty | Unit\nTube 76.1x3.2 | 3.9 | tonnes\nTube 48.3x3.2 | 4,120 | kg',
              confidenceScore: 0.9,
            },
          ],
        },
      ],
    })
  const LINES = [
    { description: 'Tube 76.1x3.2', quantity: '3.9', unit: 'tonnes' },
    { description: 'Tube 48.3x3.2', quantity: '4,120', unit: 'kg' },
  ]
  const context = (lines: unknown) => [
    { fieldName: 'delivery_note_reference', confirmedValue: '88340' },
    { fieldName: 'delivery_date', confirmedValue: '02 Apr 2026' },
    { fieldName: 'line_items', confirmedValue: JSON.stringify(lines) },
  ]

  it('saves every line as its own event with its quantity, and no block of line text', async () => {
    state.document = delivery(LINES)
    tier = 'A'
    const { status } = await confirm({ fields: [], context: context(LINES) })
    expect(status).toBe(200)
    expect(calls.lines).toHaveLength(2)
    expect((calls.lines[1] as { records: Row[] }).records[0]).toMatchObject({
      fieldName: 'quantity',
      value: 4120,
      unit: 'kg',
      trustTier: 'A',
    })
    expect(calls.facts.map(f => f.name)).not.toContain('line_items')
  })

  it('refuses a line it cannot save, saying which, before anything is written', async () => {
    state.document = delivery(LINES)
    const bad = [{ description: 'Tube', quantity: 'lots', unit: 'kg' }]
    const { status, body } = await confirm({ fields: [], context: context(bad) })
    expect(status).toBe(400)
    expect(body.error).toBe('Line 1: the quantity "lots" is not a number.')
    expect(calls.lines).toEqual([])
  })
})

// Refocus 4E.3: the supplier named on a document, matched against the
// organisation's own suppliers. Nothing is merged without a person.
describe('the supplier', () => {
  const withSupplier = (name: string) => ({
    fields: [kwh()],
    context: [{ fieldName: 'supplier_name', confirmedValue: name }],
  })

  it('makes a supplier it has not seen one of the organisation’s own', async () => {
    await confirm(withSupplier('Severn Valley Energy'))
    expect(calls.parties).toEqual([
      expect.objectContaining({ ownerEntityId: 'entity-1', name: 'Severn Valley Energy' }),
    ])
    expect(calls.aliases).toEqual([])
  })

  it('asks before taking a look-alike name as a known supplier', async () => {
    state.parties = [{ id: 'p-1', name: 'Severn Valley Energy Ltd', identifiers: {} }]
    const asked = await confirm(withSupplier('Severn Valey Energy'))
    expect(asked.status).toBe(409)
    expect(asked.body).toMatchObject({
      code: 'ASK_SUPPLIER',
      candidate: { id: 'p-1', name: 'Severn Valley Energy Ltd' },
    })
    expect(calls.written).toEqual([])
  })

  it('records "the same" as a match, and "another" as a refusal and a new supplier', async () => {
    state.parties = [{ id: 'p-1', name: 'Severn Valley Energy Ltd', identifiers: {} }]
    await confirm({ ...withSupplier('Severn Valey Energy'), supplierMatch: 'same' })
    expect(calls.aliases).toEqual([
      expect.objectContaining({ partyId: 'p-1', text: 'Severn Valey Energy', same: true }),
    ])
    expect(calls.parties).toEqual([])
    calls.aliases = []
    await confirm({ ...withSupplier('Severn Valey Energy'), supplierMatch: 'different' })
    expect(calls.aliases).toEqual([expect.objectContaining({ partyId: 'p-1', same: false })])
    expect(calls.parties).toEqual([expect.objectContaining({ name: 'Severn Valey Energy' })])
  })

  it('asks nothing for a supplier it already knows by its name or a confirmed alias', async () => {
    state.parties = [{ id: 'p-1', name: 'Severn Valley Energy Ltd', identifiers: {} }]
    expect((await confirm(withSupplier('SEVERN VALLEY ENERGY LIMITED'))).status).toBe(200)
    expect(calls.parties).toEqual([])
  })
})

// Refocus 4E.4: a bill's meter identifies its site; lines and materials name products.
describe('sites and products', () => {
  it('finds or creates the site of the bill’s meter, named by its address', async () => {
    await confirm({
      fields: [kwh()],
      context: [
        { fieldName: 'meter_reference', confirmedValue: 'MPAN 1200000000001' },
        { fieldName: 'site_address', confirmedValue: 'North Works, Dudley' },
      ],
    })
    expect(calls.sites).toEqual([
      expect.objectContaining({ meterRef: 'MPAN 1200000000001', name: 'North Works, Dudley' }),
    ])
  })

  it('finds or creates a product for each line and named material', async () => {
    state.document = electricityBill({ documentType: 'DELIVERY_NOTE', extractionJobs: [] })
    await confirm({
      fields: [],
      context: [
        { fieldName: 'delivery_date', confirmedValue: '02 Apr 2026' },
        {
          fieldName: 'line_items',
          confirmedValue: JSON.stringify([
            { description: 'Tube 76.1x3.2' },
            { description: 'Tube 48.3x3.2' },
          ]),
        },
      ],
    })
    expect(calls.sites).toEqual([])
    expect(calls.products.map(p => p.name)).toEqual(['Tube 76.1x3.2', 'Tube 48.3x3.2'])
  })
})
