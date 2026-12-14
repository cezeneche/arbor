// Confirming a reviewed document: the point at which a probabilistic extraction
// becomes permanent, chained records. The steps live in src/lib/layer2/confirm/:
// what is admissible (check), the records it becomes (prepare), the writes, in
// one transaction (write), and what follows the commit (after-commit).
import { NextRequest, NextResponse } from 'next/server'
import { TrustTier } from '@prisma/client'
import { getSessionUser } from '@/lib/session'
import { requireWriteAccess } from '@/lib/auth-helpers'
import { ok, err } from '@/lib/api-helpers'
import { prisma } from '@/lib/prisma'
import { findDuplicates, replacementsByField } from '@/lib/layer2/duplicate-check'
import { runSerializable } from '@/lib/layer2/serializable'
import { reviewTier } from '@/lib/layer2/review-tier'
import { documentPeriod } from '@/lib/review/review-policy'
import { cbamSwitchedOn, isCbamRelevant } from '@/lib/nucleos/cbam-relevance'
import { resolveJurisdiction } from '@/lib/nucleos/jurisdiction'
import { REQUEST_ID_HEADER } from '@/lib/request-id'
import { confirmRequestSchema } from '@/lib/layer2/confirm/request'
import {
  confirmFieldErrors,
  confirmedValuesOf,
  missingDocumentDateError,
  netAboveGrossErrors,
  ownershipQuestion,
} from '@/lib/layer2/confirm/check'
import { duplicateCandidates, prepareFields } from '@/lib/layer2/confirm/prepare'
import { documentIdentity, isCertificateIdentity } from '@/lib/layer2/confirm/identity'
import { factsFromConfirmed } from '@/lib/layer2/confirm/facts'
import { parseLineItems, planLineItems } from '@/lib/layer2/confirm/lines'
import { TypedRecordError } from '@/lib/layer2/typed-writer'
import { tableKindOf } from '@/lib/sheets/read-sheet'
import {
  AlreadyConfirmed,
  OverCapacity,
  writeConfirmation,
  type SupplierDecision,
} from '@/lib/layer2/confirm/write'
import { proposeParty } from '@/lib/parties/match'
import { supplierField } from '@/lib/parties/supplier-field'
import { afterConfirm } from '@/lib/layer2/confirm/after-commit'
import { severalUnanswered } from '@/lib/extraction/several-documents'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireWriteAccess()
  if (!session) return response!

  const entityId = getSessionUser(session).entityId as string
  const { id: documentId } = await params

  const body = await req.json().catch(() => null)
  const parsed = confirmRequestSchema.safeParse(body)
  if (!parsed.success) return err('Invalid request body', 'VALIDATION_ERROR', 400)
  const request = parsed.data

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      extractionJobs: {
        orderBy: { completedAt: 'desc' },
        take: 1,
        include: { extractedFields: true },
      },
    },
  })
  if (!document) return err('Document not found', 'NOT_FOUND', 404)
  if (document.entityId !== entityId) return err('Access denied', 'FORBIDDEN', 403)
  // An auto-accepted document was saved Declared with nobody checking it, and
  // this confirmation is that check: it stays open until a person has done it.
  if (document.status === 'ACCEPTED' && !document.autoAcceptedAt) {
    return err('Document already confirmed', 'ALREADY_CONFIRMED', 409)
  }
  // Its records were withdrawn from the chain's active set. Confirming would
  // put them back with no withdrawal of the withdrawal on record.
  if (document.status === 'WITHDRAWN') return err('This document was removed', 'DOCUMENT_WITHDRAWN', 409)

  const job = document.extractionJobs[0]
  const cbamDocument = isCbamRelevant(document.documentType)

  // Several documents in one file (refocus 4E.11): saved as one, two bills
  // would become one. Asked on review first.
  const several = severalUnanswered(job?.rawOutput)
  if (several) {
    return NextResponse.json(
      {
        error:
          'This file seems to hold more than one document. Say whether it is one document, or upload each one on its own.',
        code: 'SEVERAL_DOCUMENTS',
        parts: several.parts,
      },
      { status: 409 },
    )
  }

  const fieldErrors = confirmFieldErrors(document.documentType, cbamDocument, request.fields)
  if (fieldErrors.length > 0) {
    return NextResponse.json(
      {
        error: 'Some of these figures could not be saved. Check the ones highlighted.',
        code: 'FIELD_VALIDATION_ERROR',
        fields: fieldErrors,
      },
      { status: 400 },
    )
  }

  const confirmedValues = confirmedValuesOf(request)

  // Net above gross cannot be: one of the two was misread (refocus 4A.4).
  const massErrors = netAboveGrossErrors(confirmedValues)
  if (massErrors.length > 0) {
    return NextResponse.json(
      {
        error: 'Some of these figures could not be saved. Check the ones highlighted.',
        code: 'FIELD_VALIDATION_ERROR',
        fields: massErrors,
      },
      { status: 400 },
    )
  }

  // Addressed to someone else: asked, never assumed (refocus 4A.3).
  const holder = await prisma.entity.findUnique({ where: { id: entityId }, select: { legalName: true } })
  const ownershipAnswer = ownershipQuestion(confirmedValues, holder?.legalName ?? '')
  if (ownershipAnswer && request.ownership !== 'ours') {
    return NextResponse.json(
      {
        error: `This is addressed to ${ownershipAnswer.addressedTo}. Is it yours?`,
        code: 'ASK_OWNERSHIP',
        addressedTo: ownershipAnswer.addressedTo,
        fieldName: ownershipAnswer.fieldName,
      },
      { status: 409 },
    )
  }

  const missingDate = missingDocumentDateError(document.documentType, cbamDocument, confirmedValues)
  if (missingDate) {
    return NextResponse.json(
      { error: 'Add the import date before saving.', code: 'FIELD_VALIDATION_ERROR', fields: [missingDate] },
      { status: 400 },
    )
  }

  // Trust tier is re-derived server-side, and from the effective document — the
  // extraction with the reviewer's corrections applied — so clearing a compulsory
  // field during review downgrades the record instead of leaving it Verified.
  //
  // A CBAM document is judged against the CBAM vocabulary. The generic set is
  // the document type's fixed field list, which for a customs declaration names
  // `commodity_code` and `declared_weight` while a Nucleos extraction emits
  // `lines[0].cn_code` and `lines[0].net_mass_kg` — the two never intersect, so
  // the compulsory set could never be satisfied and every CBAM record came out
  // Declared no matter how well evidenced it was.
  //
  // Every other document goes through the one certification policy — the
  // admissibility spec extraction applied — so review can supply what was
  // missing but cannot turn an estimate, an expired certificate or a document
  // with no spec into Verified evidence.
  //
  // What each extracted value was read from. Verified asserts a record can be
  // confirmed against its document, so a value with no text behind it cannot
  // carry the tier — whichever policy decides it.
  //
  // The review screen calls reviewTier with the same inputs, so the tier it
  // showed is the tier saved here.
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { legalName: true },
  })
  const tierIsA =
    reviewTier({
      documentType: document.documentType,
      cbam: cbamDocument,
      hasExtraction: Boolean(job),
      extracted: new Map((job?.extractedFields ?? []).map(f => [f.fieldName, f.rawValue])),
      confirmed: confirmedValues,
      sourceText: new Map<string, string | null>(
        (job?.extractedFields ?? []).map(f => [f.fieldName, f.sourceText]),
      ),
      entityName: entity?.legalName ?? '',
      // A document with no figure is judged as of today: an expired
      // certificate is not Verified (refocus 4C.5).
      recordPeriodEnds: request.fields.length
        ? request.fields.map(f => f.periodEnd)
        : [new Date().toISOString()],
    }) === 'A'
  // A spreadsheet or export is the company's own record, never a supporting
  // document: nothing from one is Verified, by any route (O4; refocus 4B.8).
  let trustTier: TrustTier = tierIsA && !tableKindOf(document.fileType) ? TrustTier.A : TrustTier.B

  const prepared = prepareFields(request.fields)

  // Always ask before duplicating.
  // What the document is of (refocus 4C.4): two documents with different
  // identities are never asked about or replaced as the same thing.
  const ownPeriod = documentPeriod(Object.fromEntries(confirmedValues), {
    documentType: document.documentType,
  })
  const period = prepared.length
    ? {
        start: new Date(Math.min(...prepared.map(p => p.periodStart.getTime()))),
        end: new Date(Math.max(...prepared.map(p => p.periodEnd.getTime()))),
      }
    : ownPeriod
      ? { start: ownPeriod.periodStart, end: ownPeriod.periodEnd }
      : null
  const identity = documentIdentity(
    document.documentType,
    confirmedValues,
    period ?? { start: new Date(), end: new Date() },
  )
  const candidates = duplicateCandidates(prepared, cbamDocument).map(c => ({
    ...c,
    identity: identity?.identity ?? null,
  }))
  const priorRows = await prisma.dataRecord.findMany({
    where: {
      entityId,
      isActive: true,
      fieldName: { in: [...new Set(candidates.map(c => c.fieldName))] },
      documentId: { not: documentId },
    },
    select: {
      id: true,
      fieldName: true,
      domain: true,
      value: true,
      unit: true,
      periodStart: true,
      periodEnd: true,
      event: { select: { identity: true } },
    },
  })
  const priors = priorRows.map(({ event, ...r }) => ({ ...r, identity: event?.identity ?? null }))
  const duplicates = findDuplicates(candidates, priors)

  // The whole document already saved under the same identity (refocus 4C.5):
  // a certificate saved twice has no figure to compare, so it is caught here.
  const sameIdentity = identity
    ? await prisma.event.findMany({
        where: {
          entityId,
          isActive: true,
          identity: identity.identity,
          documentId: { not: documentId },
        },
        select: { document: { select: { fileName: true } } },
      })
    : []
  if (sameIdentity.length > 0 && duplicates.length === 0) {
    const files = sameIdentity.map(e => e.document?.fileName).filter(Boolean)
    duplicates.push({
      kind: 'document',
      fieldName: identityField(document.documentType),
      priorIds: [],
      priorSummary: files.length ? `in ${files.join(', ')}` : 'in an earlier document',
    })
  }
  // Keeping both of one certificate counts it twice: the second is Declared.
  if (
    sameIdentity.length > 0 &&
    request.onDuplicate === 'keep_both' &&
    isCertificateIdentity(identity?.identity)
  ) {
    trustTier = TrustTier.B
  }

  if (duplicates.length > 0 && !request.onDuplicate) {
    // The list travels with the refusal so the prompt can quote what already
    // exists rather than asking the user to go and look.
    return NextResponse.json(
      {
        error: 'These figures already exist for this period. Choose whether to replace them or keep both.',
        code: 'DUPLICATE_RECORDS',
        duplicates,
      },
      { status: 409 },
    )
  }
  // Per field: each new record supersedes its own field's duplicates only.
  const replacePriorIds =
    request.onDuplicate === 'replace' ? replacementsByField(duplicates) : new Map<string, string[]>()

  // The CBAM handoff is recorded inside the transaction, so a confirmed CBAM
  // document can never exist without its handoff on record — and can be
  // resumed from that record if everything after the commit fails.
  //
  // While CBAM is switched off (refocus 2.3) the document is saved as ever and
  // no case is put on record.
  const cbamHandoff =
    cbamDocument && cbamSwitchedOn()
      ? {
          documentId,
          entityId,
          documentType: document.documentType,
          jurisdiction: resolveJurisdiction(
            (
              await prisma.entity.findUnique({
                where: { id: entityId },
                select: { cbamJurisdiction: true },
              })
            )?.cbamJurisdiction,
          ),
          confirmed: confirmedValues,
          // From the confirmed document date, checked above, rather than the
          // periods the client sent: the quarter is the one fact about a case
          // that must come from the document.
          reportingPeriodEnd: documentPeriod(Object.fromEntries(confirmedValues), {
            documentType: document.documentType,
          })!.periodEnd,
          // What extraction read, so the case can show where each figure came from.
          readFields: (job?.extractedFields ?? []).map(f => ({
            fieldName: f.fieldName,
            extractedValue: f.rawValue,
            sourceText: f.sourceText,
            confidence: f.confidenceScore,
          })),
        }
      : null

  // The supplier named on the document (refocus 4E.3): matched against this
  // organisation's own suppliers only. A name that only looks like one of them
  // is asked about; nothing is merged without a person.
  const supplierName = (() => {
    const field = supplierField(document.documentType)
    return field ? (confirmedValues.get(field) ?? '').trim() : ''
  })()
  let supplier: SupplierDecision | null = null
  if (supplierName) {
    const [parties, aliases] = await Promise.all([
      prisma.party.findMany({
        where: { ownerEntityId: entityId, isActive: true },
        select: { id: true, name: true, identifiers: true },
      }),
      prisma.alias.findMany({
        where: { ownerEntityId: entityId, kind: 'PARTY' },
        select: { targetId: true, text: true, isActive: true },
      }),
    ])
    const proposal = proposeParty(
      { name: supplierName },
      parties.map(p => ({
        id: p.id,
        name: p.name,
        identifiers: (p.identifiers ?? {}) as Record<string, string>,
      })),
      aliases.map(a => ({ partyId: a.targetId, text: a.text, active: a.isActive })),
    )
    if (proposal.how === 'name') {
      const candidate = parties.find(p => p.id === proposal.partyId)!
      if (!request.supplierMatch) {
        return NextResponse.json(
          {
            error: `Is ${supplierName} the same supplier as ${candidate.name}?`,
            code: 'ASK_SUPPLIER',
            name: supplierName,
            candidate: { id: candidate.id, name: candidate.name },
          },
          { status: 409 },
        )
      }
      supplier = { name: supplierName, action: request.supplierMatch, partyId: candidate.id }
    } else {
      supplier = { name: supplierName, action: proposal.how === 'none' ? 'new' : 'known' }
    }
  }

  // Each line of the document as its own event (refocus 4E.1). A line with a
  // problem is for the person to fix before saving; nothing is half-saved.
  const readLineField = (job?.extractedFields ?? []).find(f => f.fieldName === 'line_items')
  const lines = planLineItems({
    documentType: document.documentType,
    documentId,
    identity: identity?.identity ?? null,
    lines: parseLineItems(confirmedValues.get('line_items')),
    readLines: parseLineItems(readLineField?.rawValue),
    source: readLineField?.sourceText ?? null,
    period: ownPeriod ? { start: ownPeriod.periodStart, end: ownPeriod.periodEnd } : null,
    documentTier: trustTier,
  })
  if (lines.problems.length > 0) {
    return NextResponse.json(
      {
        error: lines.problems.map(p => p.why).join(' '),
        code: 'FIELD_VALIDATION_ERROR',
        fields: [{ fieldName: 'line_items', message: lines.problems.map(p => p.why).join(' ') }],
      },
      { status: 400 },
    )
  }

  let written: Awaited<ReturnType<typeof writeConfirmation>>
  try {
    written = await runSerializable(tx =>
      writeConfirmation(tx, {
        documentId,
        entityId,
        userId: session.user!.id!,
        documentType: document.documentType,
        cbamDocument,
        prepared,
        trustTier,
        onDuplicate: request.onDuplicate,
        replacePriorIds,
        cbamHandoff,
        ownershipAnswer,
        identity,
        facts: factsFromConfirmed({
          confirmed: confirmedValues,
          extracted: new Map(
            (job?.extractedFields ?? []).map(f => [
              f.fieldName,
              { rawValue: f.rawValue, sourceText: f.sourceText, confidenceScore: f.confidenceScore },
            ]),
          ),
          documentTier: trustTier,
        }).facts,
        period,
        lines: lines.groups,
        supplier,
        // A bill's meter identifies its site; lines and materials name products (4E.4).
        site:
          METERED.has(document.documentType) && confirmedValues.get('meter_reference')?.trim()
            ? {
                meterRef: confirmedValues.get('meter_reference')!,
                name: confirmedValues.get('site_address') ?? null,
              }
            : null,
        products: [
          ...parseLineItems(confirmedValues.get('line_items')).map(l => l.description ?? ''),
          ...PRODUCT_FIELDS.map(f => confirmedValues.get(f) ?? ''),
        ],
      }),
    )
  } catch (e) {
    if (e instanceof TypedRecordError) return err(e.message, 'FIELD_VALIDATION_ERROR', 400)
    if (e instanceof AlreadyConfirmed) return err('Document already confirmed', 'ALREADY_CONFIRMED', 409)
    if (e instanceof OverCapacity) return err(e.detail, 'PLAN_LIMIT', 402)
    throw e
  }

  const cbam = await afterConfirm({
    documentId,
    entityId,
    documentType: document.documentType,
    requestId: req.headers.get(REQUEST_ID_HEADER),
    job,
    fields: request.fields,
    prepared,
    recordIds: written.recordIds,
    supersededScopes: written.supersededScopes,
    trustTier,
    cbamHandoff: Boolean(cbamHandoff),
  })

  return ok({
    recordIds: written.recordIds,
    documentStatus: 'ACCEPTED',
    ...(cbam
      ? {
          cbam: {
            caseId: cbam.caseId,
            status: cbam.status,
            problems: cbam.problems,
            needs: cbam.needs ?? [],
          },
        }
      : {}),
  })
}

/** The field a document's identity is read from, to name it in the duplicate question. */
function identityField(documentType: string): string {
  if (documentType.endsWith('_CERTIFICATE')) return 'certificate_number'
  if (documentType === 'CHAIN_OF_CUSTODY') return 'document_reference'
  if (documentType === 'BILL_OF_LADING') return 'bill_of_lading_number'
  if (documentType === 'AUDIT_REPORT') return 'report_reference'
  if (documentType === 'PURCHASE_ORDER') return 'po_number'
  if (documentType === 'DELIVERY_NOTE' || documentType === 'MATERIAL_INTAKE') return 'delivery_note_reference'
  if (documentType === 'FUEL_RECEIPT') return 'receipt_or_invoice_number'
  if (documentType.endsWith('_BILL')) return 'meter_reference'
  return 'invoice_number'
}

/** Bills whose meter reference identifies a site (refocus 4E.4). */
const METERED = new Set(['ELECTRICITY_BILL', 'GAS_BILL', 'WATER_RECORD'])
/** Fields that name a product or material. */
const PRODUCT_FIELDS = ['material_type', 'product_name', 'product_type'] as const
