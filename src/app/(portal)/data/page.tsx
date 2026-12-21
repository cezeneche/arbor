// Data (refocus 4H.3): an organisation's records and typed facts, one search
// box over them, and data other organisations have shared with it. Every role
// sees the same screen. Read-only; each result opens the records it covers.
import Link from 'next/link'
import { getSessionUser } from '@/lib/session'
import { requirePageSession } from '@/lib/page-auth'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { searchData, type Found } from '@/lib/layer3/data-search'
import { parkedFor } from '@/lib/switches'

const linkStyle = {
  fontSize: typography.sizes.sm,
  fontWeight: typography.weights.light,
  color: colours.navy,
  textDecoration: 'none',
}

function Group({ title, items, empty }: { title: string; items: Found[]; empty?: string }) {
  if (items.length === 0 && !empty) return null
  return (
    <section aria-label={title} style={{ marginBottom: spacing[3] }}>
      <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[1]}` }}>{title}</h2>
      {items.length === 0 ? (
        <p style={textStyles.caption}>{empty}</p>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {items.map(i => (
            <li key={i.href + i.label} style={{ padding: '4px 0' }}>
              <Link href={i.href} style={linkStyle}>
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const session = await requirePageSession()
  const entityId = getSessionUser(session).entityId as string
  const q = ((await searchParams).q ?? '').slice(0, 200)

  const found = q.trim() ? await searchData(prisma, entityId, q) : null
  const [figureCount, suppliers, products, sharedWithYou] = await Promise.all([
    prisma.dataRecord.count({ where: { entityId, isActive: true } }),
    found
      ? []
      : prisma.party.findMany({
          where: { ownerEntityId: entityId, isActive: true },
          orderBy: { name: 'asc' },
          take: 10,
          select: { id: true, name: true },
        }),
    found
      ? []
      : prisma.product.findMany({
          where: { ownerEntityId: entityId, isActive: true },
          orderBy: { name: 'asc' },
          take: 10,
          select: { id: true, name: true },
        }),
    // Data shared with you lives with the buyer network while it is parked (2.5).
    parkedFor('/supply-chain') === null
      ? prisma.dataAccessGrant.findMany({
          where: { granteeEntityId: entityId, isActive: true, revokedAt: null },
          distinct: ['grantorEntityId'],
          select: { grantorEntityId: true, grantorEntity: { select: { legalName: true } } },
        })
      : [],
  ])
  const nothing = found && Object.values(found).every(list => list.length === 0)

  return (
    <div style={{ width: '100%' }}>
      <div style={{ marginBottom: spacing[4] }}>
        <h1 style={textStyles.pageTitle}>Data</h1>
        <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 0` }}>
          Everything saved from your files: {figureCount.toLocaleString('en-GB')} figure
          {figureCount === 1 ? '' : 's'}, with the suppliers, products and references around them.{' '}
          <Link href="/records" style={linkStyle}>
            See every figure
          </Link>
        </p>
      </div>

      {figureCount === 0 && !found && (
        <p style={{ ...textStyles.sectionSubtitle, margin: `0 0 ${spacing[3]}` }}>
          Nothing is saved yet. Add a file in the{' '}
          <Link href="/inbox" style={linkStyle}>
            Inbox
          </Link>
          , check what Arbor read, and save it: its figures, suppliers and lines appear here.
        </p>
      )}

      <form
        action="/data"
        method="get"
        role="search"
        style={{ display: 'flex', gap: spacing[1], marginBottom: spacing[4] }}
      >
        <input
          name="q"
          defaultValue={q}
          aria-label="Find a figure, a supplier or a line item"
          placeholder="A supplier, a product, an invoice number, or what a figure is (electricity, waste…)"
          style={{
            flex: 1,
            maxWidth: '640px',
            padding: '10px 12px',
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.light,
            border: `1px solid ${colours.border}`,
            borderRadius: '4px',
          }}
        />
        <button
          type="submit"
          style={{
            padding: '10px 20px',
            backgroundColor: colours.navy,
            color: colours.surface,
            border: 'none',
            borderRadius: '4px',
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.medium,
            cursor: 'pointer',
          }}
        >
          Find
        </button>
      </form>

      {found ? (
        nothing ? (
          <p style={textStyles.sectionSubtitle}>
            Nothing matches “{q}”. Try a shorter word, or a supplier’s name.
          </p>
        ) : (
          <>
            <Group title="Figures" items={found.figures} />
            <Group title="Suppliers" items={found.suppliers} />
            <Group title="Products" items={found.products} />
            <Group title="Line items" items={found.lines} />
            <Group title="References" items={found.references} />
          </>
        )
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: spacing[4] }}>
          <Group
            title="Suppliers"
            items={suppliers.map(p => ({ label: p.name, href: `/records?supplier=${p.id}` }))}
            empty="Suppliers appear here as their documents are saved."
          />
          <Group
            title="Products"
            items={products.map(p => ({ label: p.name, href: `/records?product=${p.id}` }))}
            empty="Products appear here as delivery notes and invoices are saved."
          />
          {sharedWithYou.length > 0 && (
            <Group
              title="Shared with you"
              items={sharedWithYou.map(g => ({
                label: g.grantorEntity.legalName,
                href: `/supply-chain/${g.grantorEntityId}`,
              }))}
            />
          )}
        </div>
      )}
    </div>
  )
}
