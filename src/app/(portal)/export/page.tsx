import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { spacing, textStyles } from '@/lib/design-system'
import { ExportBuilder } from './ExportBuilder'
import { cookies } from 'next/headers'
import { ExportHub } from '@/components/ExportHub'
import { WORKSPACE_COOKIE, workspaceOn } from '@/lib/workspace/workspace'

export default async function ExportPage() {
  const session = await requirePageSession()

  const entityId = getSessionUser(session).entityId as string
  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { entityType: true },
  })

  // The new workspace (refocus 4H.4), for an operator previewing it (O7):
  // Export is every way out, for every role.
  const me = await prisma.user.findUnique({
    where: { id: getSessionUser(session).id as string },
    select: { isPlatformAdmin: true },
  })
  const preview = Boolean(me?.isPlatformAdmin) && workspaceOn((await cookies()).get(WORKSPACE_COOKIE)?.value)

  if (entity?.entityType !== 'BUYER' && !preview) {
    redirect('/dashboard')
  }
  if (entity?.entityType !== 'BUYER') {
    return (
      <div>
        <div style={{ marginBottom: spacing[5] }}>
          <h1 style={textStyles.pageTitle}>Export</h1>
          <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
            Every way your data leaves Arbor. The trust label travels with every figure.
          </p>
        </div>
        <ExportHub />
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

      {preview && (
        <div style={{ marginBottom: spacing[5] }}>
          <ExportHub />
        </div>
      )}
      <ExportBuilder suppliers={suppliers} buyerEntityId={entityId} />
    </div>
  )
}
