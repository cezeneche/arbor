import Link from 'next/link'
import { parsePage } from '@/lib/pagination'
import { fieldLabel, fieldMeaning } from '@/lib/layer3/field-label'
import { DOMAIN_LABELS } from '@/lib/domain-labels'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { periodOverlapWhere } from '@/lib/layer3/period-filter'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { TierBadge } from '@/components/TierBadge'
import { TrustIndicator } from '@/components/TrustIndicator'
import type { ConfidencePosterior } from '@/lib/confidence/types'
import { Pagination, PAGE_SIZE } from '@/components/Pagination'
import { RecordsQueryPanel } from '@/components/RecordsQueryPanel'
import { parkedFor } from '@/lib/switches'
import { isoDay, ownRecordsWhere } from '@/lib/layer3/own-records'
import { recordScopes } from '@/lib/layer3/record-scope'
import { RecordQualitySummary } from '@/components/RecordQualitySummary'
import { RecordTrends } from '@/components/RecordTrends'
import { BenchmarksView } from '@/components/BenchmarksView'
import { loadRecordQualityRows } from '@/lib/layer3/record-quality-rows'
import { summariseRecordQuality } from '@/lib/layer3/record-quality'
import { buildRecordTrends } from '@/lib/layer3/record-trends'
import { getCompulsoryStorableFieldsByDocumentType } from '@/lib/layer3/compulsory-fields'
import { buildQuerySuggestions } from '@/lib/layer3/query-suggestions'
import { tierLabel } from '@/lib/tier-label'
import { checkAuditPackageAllowed, type PlanTier } from '@/lib/plan-limits'
import { AuditPackageDownload } from './AuditPackageDownload'
import { z } from 'zod'
import { TrustTier } from '@prisma/client'
import { domainSchema } from '@/lib/constants'
import { RecordsSearch } from '@/components/RecordsSearch'

const DOMAINS = [
  'ENERGY',
  'MATERIALS',
  'PRODUCTION',
  'LOGISTICS',
  'EMISSIONS',
  'AGRICULTURE',
  'WASTE_AND_WATER',
  'COMPLIANCE',
]
const TIERS = ['A', 'B', 'C']

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()

  const entityId = getSessionUser(session).entityId as string
  const sp = await searchParams
  const domainFilter = sp.domain ?? null
  const tierFilter = sp.tier ?? null
  const from = isoDay(sp.from)
  const to = isoDay(sp.to)
  const period = periodOverlapWhere(from, to)
  const recordFilter = typeof sp.record === 'string' ? sp.record : null
  const page = parsePage(sp.page)
  // Benchmarks are parked (refocus 2.6): no toggle, and the view falls back to the records.
  const benchmarksOn = parkedFor('/benchmarks') === null
  const view =
    sp.view === 'trends' ? 'trends' : sp.view === 'benchmarks' && benchmarksOn ? 'benchmarks' : 'records'

  // Narrowed rather than cast: these come from the query string, so `as never`
  // was handing an arbitrary string to Prisma as an enum. An unrecognised value
  // now means "no filter", which is what an unreadable URL should do.
  const domain = domainSchema.safeParse(domainFilter)
  const tier = z.nativeEnum(TrustTier).safeParse(tierFilter)

  // Supplier, product, site and reference (refocus 4E.5), from this
  // organisation's own lists only.
  const find = {
    supplier: typeof sp.supplier === 'string' && sp.supplier ? sp.supplier : null,
    product: typeof sp.product === 'string' && sp.product ? sp.product : null,
    site: typeof sp.site === 'string' && sp.site ? sp.site : null,
    reference: typeof sp.reference === 'string' && sp.reference.trim() ? sp.reference.trim() : null,
  }
  const [scopes, suppliers, products, sites] = await Promise.all([
    recordScopes(prisma, entityId, find),
    prisma.party.findMany({
      where: { ownerEntityId: entityId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.product.findMany({
      where: { ownerEntityId: entityId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.site.findMany({
      where: { ownerEntityId: entityId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    }),
  ])

  // The same filters the download uses (refocus 4A.2).
  const where = ownRecordsWhere(
    entityId,
    { domain: domainFilter, tier: tierFilter, from, to, record: recordFilter },
    scopes,
  )
  const downloadQuery = new URLSearchParams({
    format: 'csv',
    ...(domainFilter ? { domain: domainFilter } : {}),
    ...(tierFilter ? { tier: tierFilter } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...Object.fromEntries(Object.entries(find).filter((e): e is [string, string] => Boolean(e[1]))),
  }).toString()

  const [records, total, summaryRecords, entity, suggestionRows] = await Promise.all([
    prisma.dataRecord.findMany({
      where,
      include: {
        document: { select: { id: true, fileName: true, documentType: true } },
        validationFlags: { where: { resolvedAt: null } },
      },
      orderBy: { submittedAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.dataRecord.count({ where }),
    // The data-quality summary covers the full filtered set, grouped and
    // counted by the database rather than loaded row by row.
    loadRecordQualityRows({
      entityId,
      domain: domain.success ? domain.data : undefined,
      trustTier: tier.success ? tier.data : undefined,
      period,
    }),
    prisma.entity.findUnique({ where: { id: entityId }, select: { entityType: true, planTier: true } }),
    // Unfiltered and newest-first: the query suggestions describe what this
    // entity actually holds, so they must not shift as the table is filtered.
    prisma.dataRecord.findMany({
      where: { entityId, isActive: true },
      select: { domain: true, periodEnd: true },
      orderBy: { periodEnd: 'desc' },
      take: 200,
    }),
  ])

  const latestYear = suggestionRows[0] ? new Date(suggestionRows[0].periodEnd).getFullYear() : null
  const querySuggestions = buildQuerySuggestions({
    domains: [...new Set(suggestionRows.map(r => r.domain))],
    latestYear,
  })

  // Suppliers see plain English (no tier codes); buyers see full technical detail.
  const isSupplier = entity?.entityType !== 'BUYER'

  // PRD §22.4 — verifier package generation is a paid service, not a free button.
  const packageEntitlement = checkAuditPackageAllowed((entity?.planTier ?? 'PILOT') as PlanTier)

  const totalPages = Math.ceil(total / PAGE_SIZE)

  const quality = summariseRecordQuality(summaryRecords, getCompulsoryStorableFieldsByDocumentType())

  // Trends is a secondary view of the same data - fetched only when selected, over
  // the entity's full active history (trends need every quarter, not one page).
  const trends =
    view === 'trends'
      ? buildRecordTrends(
          (
            await prisma.dataRecord.findMany({
              where: { entityId, isActive: true },
              select: {
                domain: true,
                fieldName: true,
                trustTier: true,
                value: true,
                unit: true,
                periodStart: true,
                document: { select: { documentType: true } },
              },
              orderBy: { periodStart: 'asc' },
            })
          ).map(r => ({
            domain: r.domain,
            fieldName: r.fieldName,
            trustTier: r.trustTier as 'A' | 'B' | 'C',
            value: r.value,
            unit: r.unit,
            periodStart: r.periodStart,
            documentType: r.document?.documentType ?? null,
          })),
          getCompulsoryStorableFieldsByDocumentType(),
        )
      : null

  const viewToggleStyle = (active: boolean) => ({
    fontSize: typography.sizes.sm,
    fontWeight: active ? typography.weights.medium : typography.weights.light,
    color: active ? colours.textPrimary : colours.textSecondary,
    textDecoration: 'none',
  })

  const filterLinkStyle = (active: boolean) => ({
    padding: '6px 12px',
    borderRadius: '4px',
    fontSize: typography.sizes.sm,
    fontWeight: active ? typography.weights.medium : typography.weights.light,
    color: active ? colours.navy : colours.textSecondary,
    backgroundColor: active ? colours.background : 'transparent',
    border: active ? `1px solid ${colours.border}` : '1px solid transparent',
    textDecoration: 'none',
    display: 'inline-block',
  })

  function buildFilterUrl(params: Record<string, string | null>) {
    const qs = new URLSearchParams()
    if (params.domain) qs.set('domain', params.domain)
    if (params.tier) qs.set('tier', params.tier)
    if (from && params.dates !== 'none') qs.set('from', from)
    if (to && params.dates !== 'none') qs.set('to', to)
    return `/records${qs.toString() ? '?' + qs.toString() : ''}`
  }

  function buildPageUrl(p: number) {
    const qs = new URLSearchParams()
    if (domainFilter) qs.set('domain', domainFilter)
    if (tierFilter) qs.set('tier', tierFilter)
    if (recordFilter) qs.set('record', recordFilter)
    if (from) qs.set('from', from)
    if (to) qs.set('to', to)
    if (p > 1) qs.set('page', String(p))
    return `/records${qs.toString() ? '?' + qs.toString() : ''}`
  }

  return (
    <RecordsQueryPanel
      off={parkedFor('/api/query/nl') !== null}
      plainTiers={isSupplier}
      suggestions={querySuggestions}
    >
      <div style={{ width: '100%' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: spacing[4],
          }}
        >
          <div>
            <h1 style={textStyles.pageTitle}>{recordFilter ? 'Selected record' : 'Records'}</h1>
            {recordFilter && (
              <Link href="/records" style={textStyles.caption}>
                Browse all records →
              </Link>
            )}
            <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
              {total.toLocaleString()} active record{total !== 1 ? 's' : ''}
              {domainFilter ? ` · ${DOMAIN_LABELS[domainFilter] ?? domainFilter}` : ''}
              {tierFilter
                ? ` · ${isSupplier ? tierLabel(tierFilter as 'A' | 'B' | 'C', { plain: true }) : `Tier ${tierFilter}`}`
                : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: spacing[1], alignItems: 'center' }}>
            {/* What these figures mean — folded into Records rather than a seventh
              nav slot, since it describes the records on this page. */}
            <Link
              href="/definitions"
              style={{
                padding: '10px 20px',
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                color: colours.textPrimary,
                backgroundColor: colours.surface,
                border: `1px solid ${colours.border}`,
                borderRadius: '4px',
                textDecoration: 'none',
                display: 'inline-block',
                whiteSpace: 'nowrap',
              }}
            >
              What these mean
            </Link>
            {/* The records on this page, with these filters, as a file (refocus 4A.2). */}
            <a
              href={`/api/records/export?${downloadQuery}`}
              download
              style={{
                padding: '10px 20px',
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                color: colours.textPrimary,
                backgroundColor: colours.surface,
                border: `1px solid ${colours.border}`,
                borderRadius: '4px',
                textDecoration: 'none',
                display: 'inline-block',
                whiteSpace: 'nowrap',
              }}
            >
              Download these records
            </a>
            <AuditPackageDownload
              plain={isSupplier}
              allowed={packageEntitlement.allowed}
              deniedReason={packageEntitlement.reason}
            />
          </div>
        </div>

        {/* One search over everything saved (Data until 4H.10). */}
        <RecordsSearch entityId={entityId} q={(sp.q ?? '').slice(0, 200)} />

        <RecordQualitySummary summary={quality} />

        {/* Records (default), Trends and Benchmarks are views of the same data - a
          quiet toggle, not tabs. The table stays the primary view. */}
        <div
          style={{
            display: 'flex',
            gap: spacing[3],
            marginBottom: spacing[4],
            paddingBottom: spacing[2],
            borderBottom: `1px solid ${colours.border}`,
          }}
        >
          <Link href="/records" style={viewToggleStyle(view === 'records')}>
            Records
          </Link>
          <Link href="/records?view=trends" style={viewToggleStyle(view === 'trends')}>
            Trends
          </Link>
          {benchmarksOn && (
            <Link href="/records?view=benchmarks" style={viewToggleStyle(view === 'benchmarks')}>
              Benchmarks
            </Link>
          )}
        </div>

        {view === 'trends' ? (
          <RecordTrends trends={trends!} />
        ) : view === 'benchmarks' ? (
          <BenchmarksView />
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[4] }}>
              <div>
                <p
                  style={{
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.textTertiary,
                    letterSpacing: typography.tracking.wider,
                    textTransform: 'uppercase',
                    margin: `0 0 6px`,
                  }}
                >
                  Domain
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <Link
                    href={buildFilterUrl({ domain: null, tier: tierFilter })}
                    style={filterLinkStyle(!domainFilter)}
                  >
                    All
                  </Link>
                  {DOMAINS.map(d => (
                    <Link
                      key={d}
                      href={buildFilterUrl({ domain: d, tier: tierFilter })}
                      style={filterLinkStyle(domainFilter === d)}
                    >
                      {DOMAIN_LABELS[d]}
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <p
                  style={{
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.textTertiary,
                    letterSpacing: typography.tracking.wider,
                    textTransform: 'uppercase',
                    margin: `0 0 6px`,
                  }}
                >
                  {isSupplier ? 'Certification' : 'Trust tier'}
                </p>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <Link
                    href={buildFilterUrl({ domain: domainFilter, tier: null })}
                    style={filterLinkStyle(!tierFilter)}
                  >
                    All
                  </Link>
                  {TIERS.map(t => (
                    <Link
                      key={t}
                      href={buildFilterUrl({ domain: domainFilter, tier: t })}
                      style={filterLinkStyle(tierFilter === t)}
                    >
                      {isSupplier ? tierLabel(t as 'A' | 'B' | 'C', { plain: true }) : `Tier ${t}`}
                    </Link>
                  ))}
                </div>
              </div>
              <form action="/records" method="get">
                {domainFilter && <input type="hidden" name="domain" value={domainFilter} />}
                {tierFilter && <input type="hidden" name="tier" value={tierFilter} />}
                <p
                  style={{
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.textTertiary,
                    letterSpacing: typography.tracking.wider,
                    textTransform: 'uppercase',
                    margin: `0 0 6px`,
                  }}
                >
                  Find
                </p>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '8px',
                  }}
                >
                  {(
                    [
                      ['supplier', 'Any supplier', suppliers, find.supplier],
                      ['product', 'Any product', products, find.product],
                      ['site', 'Any site', sites, find.site],
                    ] as const
                  ).map(([name, any, options, value]) =>
                    options.length > 0 ? (
                      <select
                        key={name}
                        name={name}
                        aria-label={any}
                        defaultValue={value ?? ''}
                        style={{
                          padding: '5px 8px',
                          fontSize: typography.sizes.sm,
                          fontWeight: typography.weights.light,
                          color: colours.textPrimary,
                          backgroundColor: colours.surface,
                          border: `1px solid ${colours.border}`,
                          borderRadius: '4px',
                        }}
                      >
                        <option value="">{any}</option>
                        {options.map(o => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    ) : null,
                  )}
                  <input
                    type="search"
                    name="reference"
                    aria-label="Reference"
                    placeholder="Invoice, delivery note or order number"
                    defaultValue={find.reference ?? ''}
                    style={{
                      padding: '5px 8px',
                      minWidth: '16rem',
                      fontSize: typography.sizes.sm,
                      fontWeight: typography.weights.light,
                      color: colours.textPrimary,
                      backgroundColor: colours.surface,
                      border: `1px solid ${colours.border}`,
                      borderRadius: '4px',
                    }}
                  />
                </div>
                <p
                  style={{
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.textTertiary,
                    letterSpacing: typography.tracking.wider,
                    textTransform: 'uppercase',
                    margin: `0 0 6px`,
                  }}
                >
                  Dates covered
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
                  {(
                    [
                      ['from', 'From', from],
                      ['to', 'To', to],
                    ] as const
                  ).map(([name, label, value]) => (
                    <input
                      key={name}
                      type="date"
                      name={name}
                      aria-label={label}
                      defaultValue={value ?? ''}
                      style={{
                        padding: '5px 8px',
                        fontSize: typography.sizes.sm,
                        fontWeight: typography.weights.light,
                        color: colours.textPrimary,
                        backgroundColor: colours.surface,
                        border: `1px solid ${colours.border}`,
                        borderRadius: '4px',
                      }}
                    />
                  ))}
                  <button
                    type="submit"
                    style={{ ...filterLinkStyle(true), fontFamily: 'inherit', cursor: 'pointer' }}
                  >
                    Apply
                  </button>
                  {(from || to) && (
                    <Link
                      href={buildFilterUrl({ domain: domainFilter, tier: tierFilter, dates: 'none' })}
                      style={filterLinkStyle(false)}
                    >
                      Clear
                    </Link>
                  )}
                </div>
              </form>
            </div>

            {total === 0 ? (
              <div
                style={{
                  padding: spacing[6],
                  textAlign: 'center',
                  backgroundColor: colours.surface,
                  border: `1px solid ${colours.border}`,
                  borderRadius: '8px',
                }}
              >
                <p
                  style={{
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.light,
                    color: colours.textTertiary,
                    margin: 0,
                  }}
                >
                  {domainFilter || tierFilter || from || to
                    ? 'No records match these filters.'
                    : 'No records yet.'}
                </p>
                <Link
                  href="/documents"
                  style={{
                    display: 'inline-block',
                    marginTop: spacing[2],
                    padding: '10px 20px',
                    backgroundColor: colours.navy,
                    color: colours.surface,
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.medium,
                    borderRadius: '4px',
                    textDecoration: 'none',
                  }}
                >
                  Upload a document
                </Link>
              </div>
            ) : (
              <>
                <div
                  style={{
                    backgroundColor: colours.surface,
                    border: `1px solid ${colours.border}`,
                    borderRadius: '8px',
                    overflowX: 'auto',
                  }}
                >
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr
                        style={{
                          borderBottom: `1px solid ${colours.border}`,
                          backgroundColor: colours.background,
                        }}
                      >
                        {[
                          'Field',
                          'Value',
                          'Period',
                          'Domain',
                          isSupplier ? 'Certification' : 'Trust tier',
                          'Confidence',
                          'Flags',
                          'Source',
                        ].map(col => (
                          <th
                            key={col}
                            style={{
                              padding: '10px 16px',
                              fontSize: typography.sizes.xs,
                              fontWeight: typography.weights.medium,
                              color: colours.textSecondary,
                              letterSpacing: typography.tracking.wider,
                              textTransform: 'uppercase',
                              textAlign: 'left',
                            }}
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((record, i) => {
                        const openFlags = record.validationFlags.filter(f => !f.resolvedAt)
                        const hasCritical = openFlags.some(f => f.severity === 'CRITICAL')
                        return (
                          <tr
                            key={record.id}
                            style={{
                              borderBottom: i < records.length - 1 ? `1px solid ${colours.border}` : 'none',
                              backgroundColor: hasCritical ? colours.redBg : 'transparent',
                            }}
                          >
                            {/* The plain English name, with what it counts and what it
                          leaves out on hover. The raw identifier is a legacy
                          name that embeds a unit the record is not stored in. */}
                            <td
                              title={fieldMeaning(record.fieldName, record.domain) ?? undefined}
                              style={{
                                padding: '12px 16px',
                                fontSize: typography.sizes.sm,
                                fontWeight: typography.weights.medium,
                                color: colours.textPrimary,
                              }}
                            >
                              {fieldLabel(record.fieldName, record.domain)}
                            </td>
                            <td
                              style={{
                                padding: '12px 16px',
                                fontSize: typography.sizes.sm,
                                fontWeight: typography.weights.light,
                                color: colours.textPrimary,
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {record.value.toLocaleString('en-GB', { maximumFractionDigits: 4 })}{' '}
                              {record.unit}
                            </td>
                            <td
                              style={{
                                padding: '12px 16px',
                                fontSize: typography.sizes.xs,
                                fontWeight: typography.weights.light,
                                color: colours.textSecondary,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {new Date(record.periodStart).toLocaleDateString('en-GB', {
                                month: 'short',
                                year: 'numeric',
                              })}
                              {' – '}
                              {new Date(record.periodEnd).toLocaleDateString('en-GB', {
                                month: 'short',
                                year: 'numeric',
                              })}
                            </td>
                            <td
                              style={{
                                padding: '12px 16px',
                                fontSize: typography.sizes.xs,
                                fontWeight: typography.weights.light,
                                color: colours.textSecondary,
                                textTransform: 'capitalize',
                              }}
                            >
                              {DOMAIN_LABELS[record.domain] ?? record.domain}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <TierBadge tier={record.trustTier} plain={isSupplier} />
                              {record.trustTier === 'B' && (
                                <Link
                                  href="/documents"
                                  style={{
                                    display: 'block',
                                    marginTop: '4px',
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.light,
                                    color: colours.navy,
                                    textDecoration: 'none',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  Upload to verify ↑
                                </Link>
                              )}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              <TrustIndicator
                                confidenceScore={record.confidenceScore}
                                confidencePosterior={record.confidencePosterior as ConfidencePosterior | null}
                                detail={!isSupplier}
                              />
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              {openFlags.length > 0 ? (
                                <span
                                  style={{
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.medium,
                                    color: hasCritical ? colours.red : colours.amber,
                                  }}
                                >
                                  {openFlags.length} {hasCritical ? 'critical' : 'warning'}
                                </span>
                              ) : (
                                <span
                                  style={{
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.light,
                                    color: colours.textTertiary,
                                  }}
                                >
                                  none
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '12px 16px' }}>
                              {record.document ? (
                                <Link
                                  href={`/upload/${record.document.id}/review`}
                                  style={{
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.light,
                                    color: colours.navy,
                                    textDecoration: 'none',
                                    maxWidth: '150px',
                                    display: 'block',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={record.document.fileName}
                                >
                                  {record.document.fileName}
                                </Link>
                              ) : null}
                              {record.document ? (
                                // Where in the document this value was read (refocus 4F.4).
                                <Link
                                  href={`/upload/${record.document.id}/source?record=${record.id}`}
                                  style={{
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.light,
                                    color: colours.textSecondary,
                                    textDecoration: 'none',
                                  }}
                                >
                                  Where
                                </Link>
                              ) : (
                                <span
                                  style={{
                                    fontSize: typography.sizes.xs,
                                    fontWeight: typography.weights.light,
                                    color: colours.textTertiary,
                                  }}
                                >
                                  Manual entry
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <Pagination page={page} totalPages={totalPages} buildUrl={buildPageUrl} />
              </>
            )}
          </>
        )}
      </div>
    </RecordsQueryPanel>
  )
}
