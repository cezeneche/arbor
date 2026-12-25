// Uploads (refocus 4H.11, owner, 25 December 2026): where files are added, and
// every document added, page by page. Checking what Arbor read happens on
// Records, in the review list above the saved records.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { DocumentHistory } from '@/components/DocumentHistory'
import { parsePage } from '@/lib/pagination'
import { EmailNotices } from '@/components/EmailNotices'
import { emailNoticesFor } from '@/lib/layer3/email-notices'
import { acceptedFormatsLine } from '@/lib/formats'
import { uploadAddress } from '@/lib/email/config'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'
import { parkedFor } from '@/lib/switches'

export default async function UploadsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const sp = await searchParams

  const [entity, notices] = await Promise.all([
    prisma.entity.findUnique({
      where: { id: entityId },
      select: { uploadEmailToken: true, entityType: true },
    }),
    emailNoticesFor(entityId),
  ])
  // Null until INBOUND_EMAIL_DOMAIN is configured: never show an address that bounces.
  const uploadEmail = uploadAddress(entity?.uploadEmailToken)
  const isBuyer = entity?.entityType === 'BUYER'
  const canAdd = user.role === 'ADMIN' || user.role === 'CONTRIBUTOR'

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[3] }}>
        <h1 style={textStyles.pageTitle}>Uploads</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Add your files. Arbor reads them; check what it found in Records, and they are saved.
        </p>
      </div>

      {/* Provenance guard: an ingested document becomes the uploader's own
          record. While data requests are switched on, a buyer is pointed to
          them for supplier data, so it keeps the supplier's name and label. */}
      {isBuyer && parkedFor('/supply-chain') === null && (
        <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[2]}` }}>
          Documents you add here are recorded as your organisation&apos;s own data. To obtain a
          supplier&apos;s data under their name, with its Verified or Declared label,{' '}
          <Link href="/supply-chain" style={{ color: colours.navy, textDecoration: 'none' }}>
            send a data request
          </Link>{' '}
          instead.
        </p>
      )}

      <div
        style={{
          backgroundColor: colours.surface,
          border: `1px solid ${colours.border}`,
          borderRadius: '8px',
          padding: spacing[4],
          marginBottom: spacing[1],
        }}
      >
        {canAdd ? (
          <UploadZone initialType={sp.type ?? ''} cbamOn={cbamSwitchedOn()} />
        ) : (
          <p style={{ ...textStyles.caption, margin: 0 }}>
            Your account can look but not add. The files your organisation added are below.
          </p>
        )}
      </div>
      <p style={{ ...textStyles.caption, margin: `0 0 ${spacing[4]}` }}>
        Accepted: {acceptedFormatsLine()}. Up to 50 MB each. A spreadsheet or export is saved as Declared: it
        is your own record. Only your organisation, and those you give access to, can see your files.
        {uploadEmail && (
          <>
            {' '}
            Or email them as attachments to{' '}
            <code style={{ color: colours.textSecondary }}>{uploadEmail}</code>.
          </>
        )}
      </p>

      <div id="notices">
        <EmailNotices notices={notices} />
      </div>

      {/* Every file, page by page. */}
      <DocumentHistory entityId={entityId} page={parsePage(sp.page)} open />
    </div>
  )
}
