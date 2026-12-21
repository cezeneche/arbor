// Refocus 5.7, against a real Postgres and a stand-in for both buckets.
//
// Done when: a spreadsheet, a faded photo, an XML file and a typed record come
// back intact. Each is written through Layer 2 into a database of its own, then
// backed up with the nightly scripts themselves (scripts/backup/backup.sh and
// backup-documents.sh), restored, and read back field by field and byte by byte.
//
// Needs, on PATH: pg_dump, pg_restore and psql matching the server; age and
// age-keygen; the AWS CLI; and moto_server (pip install 'moto[server]'), the
// stand-in for Supabase Storage and Cloudflare R2. The CI migrations job
// installs them. A missing tool fails the test; it is never skipped.

process.env.AUDIT_CHAIN_SECRET = 'db-test-secret'

import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Client } from 'pg'
import type { DocumentType } from '@prisma/client'

jest.setTimeout(600_000)

const ROOT = process.cwd()
const ADMIN_URL = process.env.DATABASE_URL
if (!ADMIN_URL) throw new Error('DATABASE_URL is required')
const run = `${Date.now()}`
const withDatabase = (url: string, name: string) => {
  const u = new URL(url)
  u.pathname = `/${name}`
  return u.toString()
}
// Production, for this test: a database of its own, so the drill sees only what
// this test wrote. The app's client reads DATABASE_URL when it is first loaded,
// which is after this line (the Layer 2 modules are imported in beforeAll).
const SOURCE_DB = `backup_rt_${run}`
const COPY_DB = `backup_rt_${run}_copy`
const SOURCE_URL = withDatabase(ADMIN_URL, SOURCE_DB)
const COPY_URL = withDatabase(ADMIN_URL, COPY_DB)
process.env.DATABASE_URL = SOURCE_URL

const FIXTURES = path.join(ROOT, 'src/lib/extraction/__tests__/fixtures')
const entityId = `ent_rt_${run}`
const userId = `usr_rt_${run}`
const work = mkdtempSync(path.join(tmpdir(), 'backup-rt-'))

interface Upload {
  documentId: string
  file: string
  fileType: string
  documentType: DocumentType
  key: string
}
const files: Record<'spreadsheet' | 'photo' | 'xml', Upload> = {
  spreadsheet: {
    documentId: `doc_rt_xls_${run}`,
    file: path.join(FIXTURES, 'samples/deliveries.xls'),
    fileType: 'application/vnd.ms-excel',
    documentType: 'DELIVERY_NOTE',
    key: `${entityId}/${randomUUID()}.xls`,
  },
  photo: {
    documentId: `doc_rt_jpg_${run}`,
    file: path.join(FIXTURES, 'pictures/faded-receipt.jpg'),
    fileType: 'image/jpeg',
    documentType: 'FUEL_RECEIPT',
    key: `${entityId}/${randomUUID()}.jpg`,
  },
  xml: {
    documentId: `doc_rt_xml_${run}`,
    file: path.join(FIXTURES, 'structured/goods-receipts.xml'),
    fileType: 'application/xml',
    documentType: 'MATERIAL_INTAKE',
    key: `${entityId}/${randomUUID()}.xml`,
  },
}

// ── tools ──────────────────────────────────────────────────────────────────

function need(tool: string) {
  if (spawnSync('sh', ['-c', `command -v ${tool}`]).status !== 0) {
    throw new Error(`${tool} is not on PATH; this test needs it (see the comment at the top)`)
  }
}

function sh(cmd: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 64 << 20 })
  return { status: r.status, out: r.stdout ?? '', err: r.stderr ?? '' }
}

function ok(cmd: string, args: string[], env: Record<string, string> = {}) {
  const r = sh(cmd, args, env)
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status}):\n${r.err}\n${r.out}`)
  return r.out
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as { port: number }).port
      srv.close(() => resolve(port))
    })
    srv.on('error', reject)
  })
}

let moto: ChildProcess | undefined
let s3 = ''
const S3_ENV = {
  AWS_ACCESS_KEY_ID: 'stand-in',
  AWS_SECRET_ACCESS_KEY: 'stand-in',
  AWS_DEFAULT_REGION: 'us-east-1',
}
const aws = (...args: string[]) => ok('aws', ['--endpoint-url', s3, ...args], S3_ENV)

async function admin<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: ADMIN_URL })
  await c.connect()
  try {
    return await fn(c)
  } finally {
    await c.end()
  }
}

async function rowsOf(url: string, sql: string, params: unknown[] = []) {
  const c = new Client({ connectionString: url })
  await c.connect()
  try {
    return (await c.query(sql, params)).rows
  } finally {
    await c.end()
  }
}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

// ── what this test writes ──────────────────────────────────────────────────

let typed: { eventId: string; factIds: string[]; recordIds: string[] }
let sheetEvents = 0

beforeAll(async () => {
  for (const tool of ['pg_dump', 'pg_restore', 'psql', 'age', 'age-keygen', 'aws', 'moto_server']) need(tool)

  await admin(async c => {
    await c.query(`CREATE DATABASE ${SOURCE_DB}`)
    await c.query(`CREATE DATABASE ${COPY_DB}`)
  })
  ok('npx', ['prisma', 'migrate', 'deploy'], { DATABASE_URL: SOURCE_URL })

  const { prisma } = await import('@/lib/prisma')
  const { runSerializable } = await import('@/lib/layer2/serializable')
  const { planSheetRows, writeSheetBatch } = await import('@/lib/layer2/sheet-save')
  const { readSheets, sheetRowsFor } = await import('@/lib/sheets/read-sheet')
  const { writeEventGroup } = await import('@/lib/layer2/typed-writer')
  const { createParty, recordAlias, findOrCreateProduct, findOrCreateSite } =
    await import('@/lib/parties/write')

  await prisma.entity.create({
    data: { id: entityId, legalName: 'Round Trip Ltd', country: 'GB', sector: 'manufacturing' },
  })
  await prisma.user.create({ data: { id: userId, email: `${run}@rt.test`, name: 'RT' } })
  for (const f of Object.values(files)) {
    await prisma.document.create({
      data: {
        id: f.documentId,
        entityId,
        fileName: path.basename(f.file),
        fileType: f.fileType,
        documentType: f.documentType,
        blobUrl: f.key,
        submittedById: userId,
        status: 'REVIEW_REQUIRED',
        contentHash: sha256(readFileSync(f.file)),
      },
    })
  }

  // The spreadsheet and the XML file, read by the real readers and saved as rows.
  for (const [f, kind] of [
    [files.spreadsheet, 'xls'],
    [files.xml, 'xml'],
  ] as const) {
    const bytes = new Uint8Array(readFileSync(f.file))
    const read = readSheets(bytes, kind, f.documentType)
    if ('unreadable' in read) throw new Error(read.unreadable)
    const sheet = read.sheets[0]
    const rows = sheetRowsFor(bytes, kind, sheet.name, sheet.suggestion)
    if ('unreadable' in rows) throw new Error(rows.unreadable)
    const plan = planSheetRows({
      documentType: f.documentType,
      documentId: f.documentId,
      sheet: sheet.name,
      rows: rows.rows,
    })
    expect(plan.planned.length).toBeGreaterThan(0)
    sheetEvents += await runSerializable(tx =>
      writeSheetBatch(tx, { entityId, documentId: f.documentId, userId, rows: plan.planned }),
    )
  }

  // The faded photo: a typed record a person confirmed, with its supplier, the
  // supplier's other name, a product and a site, and every kind of fact value.
  typed = await runSerializable(async tx => {
    const partyId = await createParty(tx, {
      ownerEntityId: entityId,
      name: 'Fenland Fuels Ltd',
      identifiers: { vat: 'GB123456789' },
      userId,
    })
    await recordAlias(tx, { ownerEntityId: entityId, partyId, text: 'FENLAND FUELS', same: true, userId })
    const productId = await findOrCreateProduct(tx, { ownerEntityId: entityId, name: 'Diesel', userId })
    const siteId = await findOrCreateSite(tx, {
      ownerEntityId: entityId,
      meterRef: 'PUMP-7',
      name: 'Wisbech depot',
      userId,
    })
    return writeEventGroup(tx, {
      event: {
        entityId,
        documentId: files.photo.documentId,
        kind: 'PURCHASE',
        identity: 'receipt R-0193',
        periodStart: new Date('2026-03-04T00:00:00Z'),
        periodEnd: new Date('2026-03-04T00:00:00Z'),
        partyId,
        productId,
        siteId,
        sourceRef: { page: 1, box: [0.1, 0.2, 0.5, 0.1] },
        submittedById: userId,
      },
      facts: [
        {
          name: 'receipt_number',
          value: { type: 'IDENTIFIER', text: 'R-0193' },
          sourceText: 'R-0193',
          trustTier: 'B',
          extractionMethod: 'MANUAL_ENTRY',
        },
        {
          name: 'total_amount',
          value: { type: 'MONEY', amount: '64.2050', currency: 'GBP' },
          sourceText: '£64.21',
          confidenceScore: 0.91,
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
        },
        {
          name: 'receipt_date',
          value: { type: 'DATE', date: new Date('2026-03-04T00:00:00Z') },
          sourceText: '04/03/26',
          trustTier: 'B',
          extractionMethod: 'MANUAL_ENTRY',
        },
        {
          name: 'vat_included',
          value: { type: 'BOOLEAN', value: true },
          trustTier: 'B',
          extractionMethod: 'MANUAL_ENTRY',
        },
        {
          name: 'notes',
          value: { type: 'TEXT', text: 'Faded: the pump number was typed in by hand.' },
          trustTier: 'B',
          extractionMethod: 'MANUAL_ENTRY',
        },
      ],
      records: [
        {
          domain: 'ENERGY',
          fieldName: 'total_consumption_kwh',
          value: 431.2,
          unit: 'kwh',
          originalValue: 431.2,
          originalUnit: 'kwh',
          periodStart: new Date('2026-03-04T00:00:00Z'),
          periodEnd: new Date('2026-03-04T00:00:00Z'),
          sourceText: '431.2 kWh',
          confidenceScore: 0.88,
          trustTier: 'A',
          extractionMethod: 'DOCUMENT_AI',
        },
      ],
    })
  })
  await prisma.$disconnect()

  // The stand-in buckets, holding the three files where storage keeps them.
  const port = await freePort()
  s3 = `http://127.0.0.1:${port}`
  moto = spawn('moto_server', ['-H', '127.0.0.1', '-p', String(port)], { stdio: 'ignore' })
  for (let i = 0; ; i++) {
    if (sh('aws', ['--endpoint-url', s3, 's3api', 'list-buckets'], S3_ENV).status === 0) break
    if (i > 60) throw new Error('the stand-in for the buckets did not start')
    await new Promise(r => setTimeout(r, 500))
  }
  aws('s3api', 'create-bucket', '--bucket', 'documents')
  aws('s3api', 'create-bucket', '--bucket', 'backups')
  for (const f of Object.values(files))
    aws('s3', 'cp', '--only-show-errors', f.file, `s3://documents/${f.key}`)
})

afterAll(async () => {
  moto?.kill()
  await admin(async c => {
    await c.query(`DROP DATABASE IF EXISTS ${COPY_DB} WITH (FORCE)`)
    await c.query(`DROP DATABASE IF EXISTS ${SOURCE_DB} WITH (FORCE)`)
  })
})

// ── the database ───────────────────────────────────────────────────────────

it('writes what the round trip needs: rows from each file and a typed record', async () => {
  expect(sheetEvents).toBeGreaterThan(0)
  const [{ events, facts }] = await rowsOf(
    SOURCE_URL,
    `SELECT (SELECT count(*)::int FROM "Event" WHERE "entityId" = $1) AS events,
            (SELECT count(*)::int FROM "Fact" WHERE "entityId" = $1) AS facts`,
    [entityId],
  )
  expect(events).toBe(sheetEvents + 1)
  expect(facts).toBeGreaterThanOrEqual(typed.factIds.length)
})

it('the nightly database backup restores it and finds nothing wrong', () => {
  const out = ok('bash', [path.join(ROOT, 'scripts/backup/backup.sh')], {
    KIND: 'arbor',
    SOURCE_URL,
    SCRATCH_URL: ADMIN_URL,
    BACKUP_STOP_AFTER_DRILL: '1',
  })
  const line = out.split('\n').find(l => l.startsWith('Restore verified: '))
  const summary = JSON.parse(line!.slice('Restore verified: '.length))
  expect(summary.problems).toBe(0)
  expect(summary.events).toBe(sheetEvents + 1)
  expect(summary.certifiedRowsCompared).toBeGreaterThan(summary.events + summary.facts)
})

describe('a restored copy', () => {
  const tables: [string, string][] = [
    ['Document', 'entityId'],
    ['Event', 'entityId'],
    ['Fact', 'entityId'],
    ['DataRecord', 'entityId'],
    ['AuditEntry', 'entityId'],
    ['Party', 'ownerEntityId'],
    ['Alias', 'ownerEntityId'],
    ['Product', 'ownerEntityId'],
    ['Site', 'ownerEntityId'],
  ]

  beforeAll(() => {
    const dump = path.join(work, 'source.dump')
    ok('pg_dump', [
      SOURCE_URL,
      '--format=custom',
      '--no-owner',
      '--no-privileges',
      '--schema=public',
      `--file=${dump}`,
    ])
    // As backup.sh does: the new database already has its public schema.
    const list = ok('pg_restore', ['--list', dump])
      .split('\n')
      .filter(l => !/^\d+; \d+ \d+ SCHEMA - public /.test(l))
      .join('\n')
    writeFileSync(path.join(work, 'restore.list'), list)
    ok('pg_restore', [
      '--no-owner',
      '--no-privileges',
      '--exit-on-error',
      `--use-list=${path.join(work, 'restore.list')}`,
      `--dbname=${COPY_URL}`,
      dump,
    ])
  })

  it.each(tables)('holds every %s row exactly as written', async (table, owner) => {
    const sql = `SELECT * FROM "${table}" WHERE "${owner}" = $1 ORDER BY id`
    const written = await rowsOf(SOURCE_URL, sql, [entityId])
    expect(written.length).toBeGreaterThan(0)
    expect(await rowsOf(COPY_URL, sql, [entityId])).toEqual(written)
  })

  it('the typed record reads back with every value and its links', async () => {
    const [event] = await rowsOf(COPY_URL, `SELECT * FROM "Event" WHERE id = $1`, [typed.eventId])
    expect(event).toMatchObject({
      kind: 'PURCHASE',
      identity: 'receipt R-0193',
      documentId: files.photo.documentId,
    })
    const facts = await rowsOf(
      COPY_URL,
      `SELECT f.name, f."valueText", f."valueDate", f."valueAmount"::text AS amount, f.currency, f."valueBoolean",
              p.name AS supplier, pr.name AS product, s.name AS site
       FROM "Fact" f JOIN "Event" e ON e.id = f."eventId"
       JOIN "Party" p ON p.id = e."partyId" JOIN "Product" pr ON pr.id = e."productId" JOIN "Site" s ON s.id = e."siteId"
       WHERE f."eventId" = $1 ORDER BY f.name`,
      [typed.eventId],
    )
    expect(
      facts.map(f => [f.name, f.valueText ?? f.amount ?? f.valueDate?.toISOString() ?? f.valueBoolean]),
    ).toEqual([
      ['notes', 'Faded: the pump number was typed in by hand.'],
      ['receipt_date', '2026-03-04T00:00:00.000Z'],
      ['receipt_number', 'R-0193'],
      ['total_amount', '64.2050'],
      ['vat_included', true],
    ])
    expect(facts.find(f => f.name === 'total_amount')?.currency).toBe('GBP')
    expect(new Set(facts.map(f => `${f.supplier} | ${f.product} | ${f.site}`))).toEqual(
      new Set(['Fenland Fuels Ltd | Diesel | Wisbech depot']),
    )
  })

  it('the drill passes it, and fails it once one value is changed', async () => {
    const drill = () =>
      sh('node', ['--no-warnings', path.join(ROOT, 'scripts/backup/verify-restore.mjs')], {
        RESTORED_URL: COPY_URL,
        SOURCE_URL,
        KIND: 'arbor',
      })
    expect(drill().status).toBe(0)

    // A value changed and nothing else: the chain still links and every hash is
    // still on its entry, so only reading the row itself can see it.
    const factId = typed.factIds[0]
    await rowsOf(COPY_URL, `UPDATE "Fact" SET "valueText" = 'R-0198' WHERE id = $1`, [factId])
    const after = drill()
    expect(after.status).toBe(1)
    expect(after.err).toContain(`fact ${factId}: restored differently from production`)
  })
})

// ── the files ──────────────────────────────────────────────────────────────

describe('the nightly documents backup', () => {
  const key = path.join(work, 'age.key')

  beforeAll(() => {
    ok('age-keygen', ['-o', key])
    const recipient = readFileSync(key, 'utf8').match(/public key: (age1\w+)/)![1]
    writeFileSync(path.join(work, 'recipients.txt'), `${recipient}\n`)
    ok('bash', [path.join(ROOT, 'scripts/backup/backup-documents.sh')], {
      ...S3_ENV,
      SUPABASE_S3_ENDPOINT: s3,
      SUPABASE_S3_REGION: 'us-east-1',
      SUPABASE_S3_ACCESS_KEY_ID: 'stand-in',
      SUPABASE_S3_SECRET_ACCESS_KEY: 'stand-in',
      SOURCE_URL,
      R2_ACCOUNT_ID: 'stand-in',
      R2_ACCESS_KEY_ID: 'stand-in',
      R2_SECRET_ACCESS_KEY: 'stand-in',
      R2_BUCKET: 'backups',
      R2_ENDPOINT: s3,
      AGE_RECIPIENTS_FILE: path.join(work, 'recipients.txt'),
    })
  })

  it.each(Object.entries(files))('gives the %s back byte for byte', (_, f) => {
    const sealed = path.join(work, `${path.basename(f.key)}.age`)
    aws('s3', 'cp', '--only-show-errors', `s3://backups/documents/${f.key}.age`, sealed)
    const opened = path.join(work, path.basename(f.key))
    ok('age', ['--decrypt', '-i', key, '-o', opened, sealed])
    expect(sha256(readFileSync(opened))).toBe(sha256(readFileSync(f.file)))
  })

  it('stores nothing it could read without the key', () => {
    const sealed = path.join(work, 'check.age')
    aws('s3', 'cp', '--only-show-errors', `s3://backups/documents/${files.xml.key}.age`, sealed)
    const plain = readFileSync(files.xml.file, 'latin1')
    expect(readFileSync(sealed).toString('latin1')).not.toContain(plain.slice(0, 40))
    expect(readFileSync(sealed).subarray(0, 21).toString()).toBe('age-encryption.org/v1')
  })
})
