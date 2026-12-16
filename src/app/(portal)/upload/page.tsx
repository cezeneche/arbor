import Link from 'next/link'
import { acceptedFormatsLine } from '@/lib/formats'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { aiEnabled } from '@/lib/ai/switch'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { EmailNotices, type EmailNotice } from '@/components/EmailNotices'
import { DocumentHistory } from '@/components/DocumentHistory'
import { parsePage } from '@/lib/pagination'
import { uploadAddress } from '@/lib/email/config'
import { parkedFor } from '@/lib/switches'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const sp = await searchParams
  const initialType = sp.type ?? ''

  const entity = await prisma.entity.findUnique({
    where: { id: entityId },
    select: { uploadEmailToken: true, entityType: true },
  })
  // Null until INBOUND_EMAIL_DOMAIN is configured — never show an address that bounces.
  const uploadEmail = uploadAddress(entity?.uploadEmailToken)
  const isBuyer = entity?.entityType === 'BUYER'
  const emailNotices = await emailNoticesFor(entityId)
  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[5] }}>
        <h1 style={textStyles.pageTitle}>Uploads</h1>
        <h2
          style={{
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.medium,
            margin: `${spacing[3]} 0 ${spacing[1]}`,
          }}
        >
          Upload document
        </h2>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Upload a bill, invoice, record, spreadsheet or export. Arbor reads it and asks you to check anything
          it is not sure about before saving.
          {!aiEnabled() && ' A photo or a scan is read too: check every figure against it before saving.'}
        </p>

        {/* Provenance guard - an ingested document becomes the uploader's OWN
            record (confirm/route writes under the session entity). For buyers,
            steer supplier data to the request channel so it keeps the supplier's
            name and trust tier rather than being recorded as the buyer's own. */}
        {/* Data requests are parked with the buyer network (refocus 2.5). */}
        {isBuyer && parkedFor('/supply-chain') === null && (
          <p
            style={{
              fontSize: typography.sizes.sm,
              fontWeight: typography.weights.light,
              color: colours.textSecondary,
              margin: `${spacing[2]} 0 0`,
              padding: spacing[2],
              backgroundColor: colours.surface,
              border: `1px solid ${colours.border}`,
              borderRadius: '6px',
            }}
          >
            Documents you ingest are recorded as your organisation&apos;s own data. To obtain a
            supplier&apos;s data under their name, with its Verified or Declared label,{' '}
            <Link
              href="/supply-chain"
              style={{ color: colours.navy, textDecoration: 'none', fontWeight: typography.weights.medium }}
            >
              send a data request
            </Link>{' '}
            instead.
          </p>
        )}
      </div>

      <EmailNotices notices={emailNotices} />

      <div
        style={{
          backgroundColor: colours.surface,
          border: `1px solid ${colours.border}`,
          borderRadius: '8px',
          padding: spacing[4],
        }}
      >
        {user.role === 'ADMIN' || user.role === 'CONTRIBUTOR' ? (
          <UploadZone initialType={initialType} cbamOn={cbamSwitchedOn()} />
        ) : (
          <p style={textStyles.caption}>
            Your account has read-only access. You can view uploaded documents below.
          </p>
        )}
      </div>

      <div
        style={{
          marginTop: spacing[3],
          padding: spacing[2],
          backgroundColor: colours.background,
          border: `1px solid ${colours.border}`,
          borderRadius: '6px',
        }}
      >
        <p
          style={{
            fontSize: typography.sizes.xs,
            fontWeight: typography.weights.light,
            color: colours.textTertiary,
            margin: 0,
          }}
        >
          Accepted: {acceptedFormatsLine()}. Maximum file size: 50 MB. A spreadsheet or export is saved as
          Declared: it is your own record. Documents are stored securely and only accessible to your
          organisation and buyers you have granted access.
        </p>
        {uploadEmail && (
          <p
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.light,
              color: colours.textTertiary,
              margin: `${spacing[1]} 0 0`,
            }}
          >
            Or email documents as attachments to{' '}
            <code style={{ color: colours.textSecondary }}>{uploadEmail}</code> - we&apos;ll read them and
            notify you when they&apos;re ready.
          </p>
        )}
      </div>
      <DocumentHistory
        entityId={entityId}
        page={parsePage(sp.page)}
        open={sp.documents === 'open' || parsePage(sp.page) > 1}
      />
    </div>
  )
}

// What emails brought and Arbor did not take in, in the last 30 days, until put
// away (refocus 4E.12).
async function emailNoticesFor(entityId: string): Promise<EmailNotice[]> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000)
  const rows = await prisma.notification.findMany({
    where: { entityId, type: 'EMAIL_NOT_ACCEPTED', readAt: null, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: { id: true, createdAt: true, payload: true },
  })
  return rows.map(n => {
    const p = n.payload as Partial<Omit<EmailNotice, 'id' | 'createdAt'>>
    return {
      id: n.id,
      createdAt: n.createdAt.toISOString(),
      fromEmail: p.fromEmail ?? null,
      subject: p.subject ?? null,
      accepted: p.accepted ?? 0,
      leftOut: Array.isArray(p.leftOut) ? p.leftOut : [],
    }
  })
}
