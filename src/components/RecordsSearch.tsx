// One search box over everything saved (refocus 4H.3), on Records since 4H.10
// (owner, 25 December 2026: Data is called Records). Read-only; each result
// opens the records it covers.
import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { colours, spacing, textStyles, typography } from '@/lib/design-system'
import { searchData, type Found } from '@/lib/layer3/data-search'

const linkStyle = {
  fontSize: typography.sizes.sm,
  fontWeight: typography.weights.light,
  color: colours.navy,
  textDecoration: 'none',
}

function Group({ title, items }: { title: string; items: Found[] }) {
  if (items.length === 0) return null
  return (
    <section aria-label={title} style={{ marginBottom: spacing[3] }}>
      <h2 style={{ ...textStyles.sectionTitle, margin: `0 0 ${spacing[1]}` }}>{title}</h2>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {items.map(i => (
          <li key={i.href + i.label} style={{ padding: '4px 0' }}>
            <Link href={i.href} style={linkStyle}>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export async function RecordsSearch({ entityId, q }: { entityId: string; q: string }) {
  const found = q.trim() ? await searchData(prisma, entityId, q) : null
  const nothing = found && Object.values(found).every(list => list.length === 0)
  return (
    <div style={{ marginBottom: spacing[4] }}>
      <form action="/records" method="get" role="search" style={{ display: 'flex', gap: spacing[1] }}>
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
            backgroundColor: colours.surface,
            color: colours.textPrimary,
            border: `1px solid ${colours.border}`,
            borderRadius: '4px',
            fontSize: typography.sizes.sm,
            fontWeight: typography.weights.medium,
            cursor: 'pointer',
          }}
        >
          Find
        </button>
      </form>
      {found && (
        <div style={{ marginTop: spacing[3] }}>
          {nothing ? (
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
          )}
          <Link href="/records" style={linkStyle}>
            Clear the search
          </Link>
        </div>
      )}
    </div>
  )
}
