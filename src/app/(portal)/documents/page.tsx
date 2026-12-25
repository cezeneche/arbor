// Documents (refocus 4H.10, owner, 25 December 2026): adding documents and
// checking them on one page. Upload is at the top; below it, everything waiting
// for a person, with one dropdown to show a single kind of problem (duplicates
// among them) or a single kind of document; then every document, page by page.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles } from '@/lib/design-system'
import { UploadZone } from '@/components/UploadZone'
import { DocumentHistory } from '@/components/DocumentHistory'
import { ReviewQueue } from '@/components/ReviewQueue'
import { FlaggedRecords } from '@/components/FlaggedRecords'
import { WaitingList } from '@/components/WaitingList'
import { ReviewFilter } from '@/components/ReviewFilter'
import { loadReview } from '@/lib/review/load-review'
import { parseShow, reviewOptions, showsDocument, showsSavedFigures } from '@/lib/review/review-filter'
import { summariseReviewQueue } from '@/lib/review/review-policy'
import { parsePage } from '@/lib/pagination'
import { acceptedFormatsLine } from '@/lib/formats'
import { uploadAddress } from '@/lib/email/config'
import { cbamSwitchedOn } from '@/lib/nucleos/cbam-relevance'
import { parkedFor } from '@/lib/switches'

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const user = getSessionUser(session)
  const entityId = user.entityId as string
  const sp = await searchParams
  const show = parseShow(sp.show)

  const [entity, review] = await Promise.all([
    prisma.entity.findUnique({
      where: { id: entityId },
      select: { uploadEmailToken: true, entityType: true },
    }),
    loadReview(entityId),
  ])
  // Null until INBOUND_EMAIL_DOMAIN is configured: never show an address that bounces.
  const uploadEmail = uploadAddress(entity?.uploadEmailToken)
  const isBuyer = entity?.entityType === 'BUYER'
  const canAdd = user.role === 'ADMIN' || user.role === 'CONTRIBUTOR'

  const shownIds = new Set(review.entries.filter(e => showsDocument(show, e)).map(e => e.documentId))
  const items = review.items.filter(d => shownIds.has(d.documentId))
  const waiting = review.waiting.filter(w => shownIds.has(w.documentId))
  const flagged = showsSavedFigures(show) ? review.flaggedItems : []
  const options = reviewOptions(review.entries, review.flaggedItems.length)
  const totalFields = items.reduce((n, d) => n + d.fields.length, 0)
  const { estimatedMinutes } = summariseReviewQueue(totalFields)
  const nothingWaiting = review.entries.length === 0 && review.flaggedItems.length === 0

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[3] }}>
        <h1 style={textStyles.pageTitle}>Documents</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Add your files. Arbor reads them, you check what it found, and they are saved.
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

      <section id="review" aria-label="To review" style={{ marginBottom: spacing[4] }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing[2],
            marginBottom: spacing[1],
          }}
        >
          <h2 style={{ ...textStyles.sectionTitle, margin: 0 }}>To review</h2>
          {!nothingWaiting && <ReviewFilter options={options} value={show} />}
        </div>
        <p style={{ ...textStyles.sectionSubtitle, margin: `0 0 ${spacing[2]}`, maxWidth: '640px' }}>
          {nothingWaiting
            ? review.anyFiles
              ? 'Everything is up to date. Nothing needs checking.'
              : 'Nothing to check yet. Add a file above, and anything Arbor needs you to check appears here.'
            : items.length > 0
              ? `${totalFields} value${totalFields === 1 ? '' : 's'} across ${items.length} document${items.length === 1 ? '' : 's'} to check, about ${estimatedMinutes} minute${estimatedMinutes === 1 ? '' : 's'}.`
              : waiting.length > 0 || flagged.length > 0
                ? 'Waiting for you, below.'
                : 'Nothing of this kind is waiting.'}
        </p>
        <WaitingList items={waiting} />
        {items.length > 0 && (
          <ReviewQueue key={show} initial={items} emptyText="Everything shown here is checked." />
        )}
        <FlaggedRecords key={`saved-${show}`} initial={flagged} />
      </section>

      {/* Every file, page by page. */}
      <DocumentHistory
        entityId={entityId}
        page={parsePage(sp.page)}
        open={sp.documents === 'open' || parsePage(sp.page) > 1}
      />
    </div>
  )
}
