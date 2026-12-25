import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { spacing, textStyles } from '@/lib/design-system'
import { ExportBuilder } from './ExportBuilder'
import { ExportHub } from '@/components/ExportHub'
import { AuditPackageDownload } from '@/components/AuditPackageDownload'
import { checkAuditPackageAllowed, type PlanTier } from '@/lib/plan-limits'

export default async function ExportPage() {
  const session = await requirePageSession()

  const entityId = getSessionUser(session).entityId as string
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { entityType: true, planTier: true },
  })
  // A pack for an auditor (PRD §22.4: gated by plan), moved here from Records (4H.11).
  const entitlement = checkAuditPackageAllowed((entity?.planTier ?? 'PILOT') as PlanTier)
  const isSupplier = entity?.entityType !== 'BUYER'
  const auditPackage = (
    <AuditPackageDownload
      plain={isSupplier}
      allowed={entitlement.allowed}
      deniedReason={entitlement.reason}
    />
  )

  // Export is every way out, for every role (refocus 4H.4); buyers also
  // assemble their suppliers' records below.
  if (entity?.entityType !== 'BUYER') {
    return (
      <div>
        <div style={{ marginBottom: spacing[5] }}>
          <h1 style={textStyles.pageTitle}>Export</h1>
          <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
            Every way your data leaves Arbor. The trust label travels with every figure.
          </p>
        </div>
        <ExportHub auditPackage={auditPackage} />
      </div>
    )
  }

  // Suppliers this buyer has active access grants from
  const grants = await prisma.dataAccessGrant.findMany({
    where: { granteeEntityId: entityId, isActive: true },
    select: {
      grantorEntityId: true,
      grantorEntity: { select: { legalName: true } },
      domain: true,
    },
    distinct: ['grantorEntityId'],
    orderBy: { grantorEntity: { legalName: 'asc' } },
  })

  const suppliers = grants.map(g => ({
    id: g.grantorEntityId,
    name: g.grantorEntity.legalName,
  }))

  return (
    <div>
      <div style={{ marginBottom: spacing[5] }}>
        <h1 style={textStyles.pageTitle}>Export data</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Assemble records from across your supply chain and download them, each with its trust label
          (Verified, Declared or Estimated) and where it came from.
        </p>
      </div>

      <div style={{ marginBottom: spacing[5] }}>
        <ExportHub auditPackage={auditPackage} />
      </div>
      <ExportBuilder suppliers={suppliers} buyerEntityId={entityId} />
    </div>
  )
}
