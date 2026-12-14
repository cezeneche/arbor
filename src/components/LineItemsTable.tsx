'use client'

// A document's lines as a table in review (refocus 4E.1): each row corrected
// on its own, rows added or removed. The value stays the JSON list the save
// reads, so nothing else in review changes.

import { colours, typography, spacing } from '@/lib/design-system'

interface Line {
  description?: string
  quantity?: string
  unit?: string
  unit_price?: string
}

function parse(value: string): Line[] {
  try {
    const parsed = JSON.parse(value) as unknown
    return Array.isArray(parsed) ? (parsed as Line[]) : []
  } catch {
    return []
  }
}

const COLUMNS: { key: keyof Line; label: string; width: string }[] = [
  { key: 'description', label: 'Description', width: '50%' },
  { key: 'quantity', label: 'Quantity', width: '20%' },
  { key: 'unit', label: 'Unit', width: '20%' },
]

export function LineItemsTable({
  id,
  value,
  onChange,
}: {
  id: string
  value: string
  onChange: (value: string) => void
}) {
  const lines = parse(value)
  const save = (next: Line[]) => onChange(JSON.stringify(next))
  const cellInput = {
    width: '100%',
    padding: '6px 8px',
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.light,
    border: `1px solid ${colours.border}`,
    borderRadius: '4px',
    color: colours.textPrimary,
    backgroundColor: colours.surface,
    boxSizing: 'border-box' as const,
  }
  const small = {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.light,
    color: colours.textTertiary,
  }

  return (
    <div id={id}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...small, textAlign: 'left', width: '4%' }}>#</th>
            {COLUMNS.map(c => (
              <th key={c.key} style={{ ...small, textAlign: 'left', width: c.width, padding: '0 4px 4px' }}>
                {c.label}
              </th>
            ))}
            <th style={{ width: '6%' }} />
          </tr>
        </thead>
        <tbody>
          {lines.map((line, i) => (
            <tr key={i}>
              <td style={small}>{i + 1}</td>
              {COLUMNS.map(c => (
                <td key={c.key} style={{ padding: '2px 4px' }}>
                  <input
                    aria-label={`Line ${i + 1} ${c.label.toLowerCase()}`}
                    value={line[c.key] ?? ''}
                    onChange={e =>
                      save(lines.map((l, j) => (j === i ? { ...l, [c.key]: e.target.value } : l)))
                    }
                    style={cellInput}
                  />
                </td>
              ))}
              <td>
                <button
                  onClick={() => save(lines.filter((_, j) => j !== i))}
                  aria-label={`Remove line ${i + 1}`}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: colours.textTertiary,
                    cursor: 'pointer',
                  }}
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        onClick={() => save([...lines, { description: '', quantity: '', unit: '' }])}
        style={{
          marginTop: spacing[1],
          background: 'none',
          border: 'none',
          padding: 0,
          color: colours.navy,
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          cursor: 'pointer',
        }}
      >
        Add a line
      </button>
    </div>
  )
}
