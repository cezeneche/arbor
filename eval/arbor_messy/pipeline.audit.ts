// Runs the REAL extract-document workflow over every messy input.
//
// Real: file sniffing, the Inngest handler, all model calls, the Nucleos service
// and the brain (both booted by run.sh), admissibility, auto-accept, the
// duplicate check, unit canonicalisation, the audit-chained record writer, the
// constraint gate, confirm validation and the CBAM case payload.
// Stood in: Postgres (an in-memory store), file storage and notifications.
// Not exercised: Inngest's own retries, HTTP routes, sign-in, the screens.
import { readFileSync, writeFileSync } from 'fs'
import path from 'path'

type Any = any
// The set to read: the free test set by default, or a folder outside the
// repository (refocus 1.5: SET_DIR holds inputs/ and expected/cases.json;
// results go to RESULTS_DIR).
const SET = process.env.SET_DIR ?? path.join(process.cwd(), 'eval/arbor_messy')
const RESULTS = process.env.RESULTS_DIR ?? path.join(SET, 'results')
const spec = JSON.parse(readFileSync(path.join(SET, 'expected/cases.json'), 'utf8'))
const store: Any = { documents: new Map(), jobs: new Map(), records: [], audit: [], flags: [] }
let seq = 0
const id = (p: string) => `${p}${++seq}`
const entity = {
  id: 'ent1',
  legalName: spec.entity as string,
  sector: 'steel',
  planTier: 'PILOT',
  cbamJurisdiction: 'UK',
}

jest.mock('@/inngest/client', () => ({
  inngest: { createFunction: (_c: Any, h: Any) => ({ handler: h }), send: async () => ({}) },
}))
jest.mock('@/lib/notifications', () => ({ sendNotification: async () => {} }))
jest.mock('@/lib/storage-retrieval', () => ({
  fetchDocumentAsBase64: async (p: string) => (globalThis as Any).__files[p],
}))
jest.mock('@/lib/prisma', () => ({
  prisma: new Proxy({}, { get: (_t, k) => (globalThis as Any).__prisma[k] }),
}))

const match = (r: Any, w: Any = {}): boolean =>
  Object.entries(w).every(([k, v]: [string, Any]) => {
    if (k === 'OR') return v.some((x: Any) => match(r, x))
    const a = r[k]
    if (v instanceof Date) return a?.getTime() === v.getTime()
    if (v && typeof v === 'object') {
      if ('in' in v) return v.in.includes(a)
      if ('not' in v) return a !== v.not
      if ('notIn' in v) return !v.notIn.includes(a)
    }
    return a === v
  })
const docView = (d: Any) =>
  d && {
    ...d,
    entity,
    extractionJobs: [...store.jobs.values()].filter((j: Any) => j.documentId === d.id).slice(-1),
  }
const client: Any = {
  document: {
    findUnique: async ({ where }: Any) => docView(store.documents.get(where.id)) ?? null,
    findUniqueOrThrow: async ({ where }: Any) => docView(store.documents.get(where.id)),
    update: async ({ where, data }: Any) => Object.assign(store.documents.get(where.id), data),
    updateMany: async ({ where, data }: Any) => {
      let n = 0
      for (const d of store.documents.values())
        if (match(d, where)) {
          Object.assign(d, data)
          n++
        }
      return { count: n }
    },
    findMany: async () => [],
    count: async () => 0,
  },
  extractionJob: {
    create: async ({ data }: Any) => {
      const j = { id: id('job'), extractedFields: [], ...data }
      store.jobs.set(j.id, j)
      return j
    },
    update: async ({ where, data }: Any) => {
      const { extractedFields, ...rest } = data
      const j = store.jobs.get(where.id)
      Object.assign(j, rest)
      if (extractedFields?.create) j.extractedFields = extractedFields.create
      return j
    },
    updateMany: async () => ({ count: 0 }),
  },
  dataRecord: {
    findMany: async ({ where }: Any) =>
      store.records.filter((r: Any) => match(r, where)).map((r: Any) => ({ ...r, entity })),
    create: async ({ data }: Any) => {
      const r = { id: id('rec'), ...data }
      store.records.push(r)
      return r
    },
    update: async ({ where, data }: Any) =>
      Object.assign(
        store.records.find((r: Any) => r.id === where.id),
        data,
      ),
    updateMany: async ({ where, data }: Any) => {
      const hit = store.records.filter((r: Any) => match(r, where))
      hit.forEach((r: Any) => Object.assign(r, data))
      return { count: hit.length }
    },
    count: async () => store.records.length,
  },
  auditEntry: {
    findFirst: async () => store.audit[store.audit.length - 1] ?? null,
    create: async ({ data }: Any) => {
      store.audit.push(data)
      return data
    },
  },
  entity: { findUnique: async () => entity },
  validationFlag: {
    findMany: async () => [],
    createMany: async ({ data }: Any) => {
      store.flags.push(...data)
      return { count: data.length }
    },
  },
}
const nothing = new Proxy({}, { get: () => async () => [] })
;(globalThis as Any).__prisma = new Proxy(client, {
  get: (t, k: string) =>
    k === '$transaction'
      ? async (f: Any) => f((globalThis as Any).__prisma)
      : k in t
        ? t[k]
        : k === 'then'
          ? undefined
          : {
              findMany: async () => [],
              findFirst: async () => null,
              findUnique: async () => null,
              count: async () => 0,
            },
})
;(globalThis as Any).__files = {}
void nothing

import { extractDocumentFunction } from '@/inngest/functions/extract-document'
import { classifyFile, isAdmitted } from '@/lib/upload/file-kinds'
import { confirmAsShown, sheetAsShown } from './confirm-as-shown'
import { stopOcr } from '@/lib/extraction/ocr'
import { tableKindOf } from '@/lib/sheets/read-sheet'
import { severalUnanswered } from '@/lib/extraction/several-documents'
import { sha256Hex } from '@/lib/upload/content-hash'

const only = process.env.ONLY?.split(',')

// The picture engine runs in a worker thread: stopped, so the run can end (refocus 4D).
afterAll(() => stopOcr())

test('pipeline', async () => {
  const results: Any[] = []
  // As the upload routes do (refocus 4E.9): the same bytes again are held at
  // upload, and the person is asked, before anything is read.
  const uploaded = new Map<string, string>()
  for (const c of spec.cases) {
    if (only && !only.includes(c.id)) continue
    const bytes = readFileSync(path.join(SET, 'inputs', c.file))
    // As the upload routes do (refocus 4B.2): by content, and only kinds Arbor reads.
    const kind = classifyFile(new Uint8Array(bytes))
    const type = 'kind' in kind && isAdmitted(kind.kind) ? kind.mime : null
    const started = Date.now()
    if (!type) {
      results.push({
        id: c.id,
        file: c.file,
        stage: 'upload',
        status: 'REJECTED_AT_UPLOAD',
        ms: 0,
        started,
        fields: [],
        records: [],
      })
      continue
    }
    const hash = sha256Hex(new Uint8Array(bytes))
    if (uploaded.has(hash)) {
      results.push({
        id: c.id,
        file: c.file,
        stage: 'upload',
        status: 'ASKED_REPEAT_AT_UPLOAD',
        repeatOf: uploaded.get(hash),
        ms: 0,
        started,
        fields: [],
        records: [],
      })
      continue
    }
    uploaded.set(hash, c.file)
    const docId = `doc${c.id}`
    // CHOOSE=none (refocus 4E.8): every file uploaded with "Let Arbor decide".
    const chosen = process.env.CHOOSE === 'none' ? 'OTHER' : c.type
    store.documents.set(docId, {
      id: docId,
      entityId: entity.id,
      documentType: chosen,
      blobUrl: docId,
      status: 'PENDING',
      submittedById: 'u1',
      autoAcceptedAt: null,
      fileName: c.file,
    })
    ;(globalThis as Any).__files[docId] = { base64: bytes.toString('base64'), mediaType: type }
    let ret: Any = null,
      threw: string | null = null
    try {
      ret = await (extractDocumentFunction as Any).handler({
        event: {
          data: {
            documentId: docId,
            entityId: entity.id,
            entityName: entity.legalName,
            documentType: chosen,
          },
        },
        step: { run: async (_n: string, f: Any) => f() },
      })
    } catch (e: Any) {
      threw = `${e.name}: ${e.message}`.slice(0, 400)
    }
    const doc = store.documents.get(docId)
    const job = [...store.jobs.values()].filter((j: Any) => j.documentId === docId).slice(-1)[0]
    const recs = store.records.filter((r: Any) => r.documentId === docId && r.isActive)
    let confirm: Any = null
    try {
      // As the confirm route does (refocus 4E.11): several documents in one file
      // are asked about before anything is saved.
      const several = severalUnanswered(job?.rawOutput)
      confirm = several
        ? { outcome: 'asks: several documents', reason: JSON.stringify(several.parts) }
        : job?.rawOutput?.sheets
          ? sheetAsShown(new Uint8Array(bytes), tableKindOf(type)!, doc.documentType, job.rawOutput.sheets)
          : job?.extractedFields?.length
            ? confirmAsShown(
                doc.documentType,
                job.extractedFields,
                store.records.filter((r: Any) => r.isActive && r.documentId !== doc.id),
                entity.legalName,
              )
            : { outcome: 'refused', reason: 'nothing extracted' }
    } catch (e: Any) {
      confirm = { outcome: 'threw', reason: String(e) }
    }
    results.push({
      id: c.id,
      file: c.file,
      type: c.type,
      decidedType: doc.documentType,
      stage: 'done',
      started,
      ms: Date.now() - started,
      status: doc.status,
      autoAccepted: Boolean(doc.autoAcceptedAt) && recs.length > 0,
      ret,
      threw,
      jobError: job?.errorMessage ?? null,
      confirmedType: job?.rawOutput?.documentTypeConfirmed ?? job?.documentClass ?? null,
      typeCheck: job?.rawOutput?.typeCheck ?? null,
      truncated: job?.truncated ?? null,
      notes: job?.rawOutput?.extractionNotes ?? null,
      docFlags: job?.rawOutput?.flags ?? null,
      // Checks inside the document (refocus 4F.1).
      checks: job?.rawOutput?.checks ?? null,
      quality: job?.imageQualityScore ?? null,
      fields: (job?.extractedFields ?? []).map((f: Any) => ({
        name: f.fieldName,
        value: f.rawValue,
        unit: f.rawUnit,
        conf: f.confidenceScore,
        flagged: f.flagged,
        why: f.flagReason,
        src: f.sourceText,
      })),
      records: recs.map((r: Any) => ({
        fieldName: r.fieldName,
        value: r.value,
        unit: r.unit,
        originalValue: r.originalValue,
        originalUnit: r.originalUnit,
        periodStart: r.periodStart,
        periodEnd: r.periodEnd,
        tier: r.trustTier,
        conf: r.confidenceScore,
        hasSource: Boolean(r.sourceText),
      })),
      flagsOnRecords: store.flags
        .filter((f: Any) => recs.some((r: Any) => r.id === f.dataRecordId))
        .map((f: Any) => f.message),
      confirm,
    })
    process.stderr.write(
      `${c.id} ${c.type} ${Date.now() - started}ms -> ${doc.status}${threw ? ' THREW ' + threw.slice(0, 120) : ''}\n`,
    )
    writeFileSync(path.join(RESULTS, process.env.OUT ?? 'run.json'), JSON.stringify(results, null, 1))
  }
  writeFileSync(path.join(RESULTS, process.env.OUT ?? 'run.json'), JSON.stringify(results, null, 1))
})
