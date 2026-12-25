'use client'
// The dropdown above the review list on Records (refocus 4H.10, 4H.11): one kind of
// problem, duplicates among them, or one kind of document. Changing it shows
// that part of the list at once; without JavaScript, the button does.
import { useRouter } from 'next/navigation'
import { colours, spacing, typography } from '@/lib/design-system'
import type { ReviewOption } from '@/lib/review/review-filter'

export function ReviewFilter({ options, value }: { options: ReviewOption[]; value: string }) {
  const router = useRouter()
  const groups = ['Problem', 'Kind of document'] as const
  return (
    <form
      action="/records#review"
      method="get"
      style={{ display: 'flex', gap: spacing[1], alignItems: 'center' }}
    >
      <label
        htmlFor="review-show"
        style={{
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          color: colours.textSecondary,
        }}
      >
        Show
      </label>
      <select
        id="review-show"
        name="show"
        value={value}
        onChange={e => router.push(`/records?show=${encodeURIComponent(e.target.value)}#review`)}
        style={{
          padding: '6px 8px',
          fontSize: typography.sizes.sm,
          fontWeight: typography.weights.light,
          border: `1px solid ${colours.border}`,
          borderRadius: '4px',
          backgroundColor: colours.surface,
          color: colours.textPrimary,
        }}
      >
        {options
          .filter(o => !o.group)
          .map(o => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        {groups.map(g =>
          options.some(o => o.group === g) ? (
            <optgroup key={g} label={g}>
              {options
                .filter(o => o.group === g)
                .map(o => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
            </optgroup>
          ) : null,
        )}
      </select>
      <noscript>
        <button type="submit">Show</button>
      </noscript>
    </form>
  )
}
