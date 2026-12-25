import { redirect } from 'next/navigation'
import { CbamSectionToggle } from './CbamSectionToggle'
import { getSessionUser } from '@/lib/session'
import Link from 'next/link'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { ProfileEditor } from './ProfileEditor'
import { OrganisationEditor } from './OrganisationEditor'
import { BenchmarkConsentToggle } from './api-keys/BenchmarkConsentToggle'
import { JurisdictionSelector } from './JurisdictionSelector'
import { TwoFactorSetup } from './TwoFactorSetup'
import { resolveJurisdiction } from '@/lib/nucleos/jurisdiction'
import { logsAndAccessLinks } from '@/lib/settings-links'
import { parkedFor } from '@/lib/switches'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'
import { OrganisationIdCard } from '@/components/OrganisationIdCard'
import { StaffPages } from '@/components/StaffPages'

export default async function SettingsPage() {
  const session = await requirePageSession()
  // Benchmarks are parked (refocus 2.6): no consent toggle, no mention. The stored consent stays.
  const benchmarksOn = parkedFor('/benchmarks') === null

  const userId = getSessionUser(session).id
  const entityId = getSessionUser(session).entityId as string
  const sessionRole = getSessionUser(session).role

  const [user, entity] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, role: true, twoFactorEnabled: true, isPlatformAdmin: true },
    }),
    prisma.entity.findUnique({
      where: { id: entityId },
      select: {
        legalName: true,
        registrationNumber: true,
        country: true,
        sector: true,
        entityType: true,
        allowBenchmarkAggregation: true,
        cbamJurisdiction: true,
        cbamEnabled: true,
        _count: { select: { cbamCaseLinks: true } },
      },
    }),
  ])
  const cbamDocuments = await prisma.document.count({
    where: { entityId, documentType: { in: ['CUSTOMS_DECLARATION', 'CBAM_DECLARATION'] } },
  })

  if (!user || !entity) redirect('/login')

  const divider = (
    <div style={{ height: '1px', backgroundColor: colours.border, margin: `${spacing[4]} 0` }} />
  )

  const sectionStyle = {
    backgroundColor: colours.surface,
    border: `1px solid ${colours.border}`,
    borderRadius: '8px',
    padding: spacing[3],
  }

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[4] }}>
        <h1 style={textStyles.pageTitle}>Settings</h1>
        <p style={{ ...textStyles.pageSubtitle, marginTop: spacing[1] }}>
          Manage your account, organisation profile, and data preferences.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
        {/* Account */}
        <div style={sectionStyle}>
          <ProfileEditor name={user.name} email={user.email} role={user.role} />
        </div>

        {/* Organisation */}
        <div style={sectionStyle}>
          <OrganisationEditor
            legalName={entity.legalName}
            registrationNumber={entity.registrationNumber ?? null}
            country={entity.country}
            sector={entity.sector}
            entityType={entity.entityType}
            isAdmin={sessionRole === 'ADMIN'}
          />
          <OrganisationIdCard entityId={entityId} />
        </div>

        {/* Imports — whether CBAM is shown, and the regime every CBAM document is read under.
          Hidden while CBAM is switched off (refocus 2.3). */}
        {cbamSwitchedOn() && (
          <div style={sectionStyle}>
            <CbamSectionToggle
              initialValue={entity.cbamEnabled}
              hasActivity={cbamDocuments > 0 || entity._count.cbamCaseLinks > 0}
              isAdmin={sessionRole === 'ADMIN'}
            />
            <JurisdictionSelector
              initialValue={resolveJurisdiction(entity.cbamJurisdiction)}
              isAdmin={sessionRole === 'ADMIN'}
            />
          </div>
        )}

        {/* Data preferences */}
        <div style={sectionStyle}>
          <p style={{ ...textStyles.sectionTitle, marginBottom: spacing[1] }}>Data preferences</p>
          <p style={{ ...textStyles.sectionSubtitle, marginBottom: spacing[2] }}>
            Control how your data is used beyond your own account.
          </p>
          {benchmarksOn && <BenchmarkConsentToggle initialValue={entity.allowBenchmarkAggregation} />}
          {divider}
          <p style={{ ...textStyles.caption, color: colours.textTertiary, lineHeight: '1.6' }}>
            To request account closure or permanent data deletion, contact{' '}
            <a
              href="mailto:support@arbor.uk"
              style={{ color: colours.textSecondary, textDecoration: 'underline' }}
            >
              support@arbor.uk
            </a>
            . Your certified records will be retained for audit chain integrity until the request is
            processed.
          </p>
        </div>

        {/* Reports & logs - reads-not-fills tools, kept off the primary nav */}
        <div style={sectionStyle}>
          <p style={{ ...textStyles.sectionTitle, marginBottom: spacing[1] }}>Logs &amp; access</p>
          <p style={{ ...textStyles.sectionSubtitle, marginBottom: spacing[2] }}>
            Review the history of every change to your data. Data quality
            {benchmarksOn ? ', trends and benchmarks' : ' and trends'} now live in Records.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {logsAndAccessLinks(entity.entityType).map(row => (
              <div
                key={row.href}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: spacing[2],
                }}
              >
                <div>
                  <p style={textStyles.rowTitle}>{row.label}</p>
                  <p style={{ ...textStyles.caption, marginTop: '2px' }}>{row.desc}</p>
                </div>
                <Link
                  href={row.href}
                  style={{
                    padding: '6px 14px',
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.navy,
                    border: `1px solid ${colours.border}`,
                    borderRadius: '4px',
                    textDecoration: 'none',
                    letterSpacing: typography.tracking.wide,
                    whiteSpace: 'nowrap' as const,
                  }}
                >
                  Open
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Security */}
        <div style={sectionStyle}>
          <TwoFactorSetup enabled={user.twoFactorEnabled} isAdmin={sessionRole === 'ADMIN'} />
        </div>

        {/* Connect your systems: API keys and webhooks (moved here from Export, 4H.11). */}
        <div style={sectionStyle}>
          <p style={textStyles.sectionTitle}>Connect your systems</p>
          <p style={{ ...textStyles.sectionSubtitle, margin: `4px 0 ${spacing[2]}` }}>
            Read and send data from your own tools, and be told when a document is read or saved.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {[
              {
                href: '/settings/api-keys',
                label: 'API keys',
                desc: 'Let your ERP or accounting system read your records, or send figures in.',
              },
              {
                href: '/settings/webhooks',
                label: 'Webhooks',
                desc: 'Signed messages to your systems when a document is read or saved, or access changes.',
              },
            ].map(row => (
              <div
                key={row.href}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: spacing[2],
                }}
              >
                <div>
                  <p style={textStyles.rowTitle}>{row.label}</p>
                  <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>{row.desc}</p>
                </div>
                <Link
                  href={row.href}
                  style={{
                    padding: '6px 14px',
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.medium,
                    color: colours.navy,
                    border: `1px solid ${colours.border}`,
                    borderRadius: '4px',
                    textDecoration: 'none',
                    letterSpacing: typography.tracking.wide,
                    whiteSpace: 'nowrap' as const,
                  }}
                >
                  Manage
                </Link>
              </div>
            ))}
          </div>
        </div>

        {/* Admin-only: connectors, SSO */}
        {sessionRole === 'ADMIN' && (
          <div style={sectionStyle}>
            <p style={{ ...textStyles.sectionTitle, marginBottom: spacing[2] }}>Administration</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[
                {
                  href: '/settings/integrations',
                  label: 'ERP & customs integrations',
                  desc: 'Connect CDS, SAP, or NetSuite to pull data automatically.',
                },
                {
                  href: '/settings/sso',
                  label: 'Single sign-on',
                  desc: 'Connect your identity provider via WorkOS.',
                },
              ].map(row => (
                <div
                  key={row.href}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: spacing[2],
                  }}
                >
                  <div>
                    <p style={textStyles.rowTitle}>{row.label}</p>
                    <p style={{ ...textStyles.caption, margin: '2px 0 0' }}>{row.desc}</p>
                  </div>
                  <Link
                    href={row.href}
                    style={{
                      padding: '6px 14px',
                      fontSize: typography.sizes.xs,
                      fontWeight: typography.weights.medium,
                      color: colours.navy,
                      border: `1px solid ${colours.border}`,
                      borderRadius: '4px',
                      textDecoration: 'none',
                      letterSpacing: typography.tracking.wide,
                      whiteSpace: 'nowrap' as const,
                    }}
                  >
                    Manage
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        <StaffPages isPlatformAdmin={user.isPlatformAdmin} />
      </div>
    </div>
  )
}
