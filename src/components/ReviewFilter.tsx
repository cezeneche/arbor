'use client'
// The dropdown above the review list on Records (refocus 4H.10, 4H.11): one kind of
// problem, duplicates among them, or one kind of document. Changing it shows
// that part of the list at once; without JavaScript, the button does.
import { useRouter } from 'next/navigation'
import { colours, spacing, typography } from '@/lib/design-system'
import type { ReviewOption } from '@/lib/review/review-filter'
import { fieldBox } from '@/lib/field-box'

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
      <div style={{ position: 'relative' }}>
        <select
          id="review-show"
          name="show"
          value={value}
          onChange={e => router.push(`/records?show=${encodeURIComponent(e.target.value)}#review`)}
          style={{
            ...fieldBox,
            appearance: 'none',
            WebkitAppearance: 'none',
            paddingRight: '36px',
            minWidth: '16rem',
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
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: '12px',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            color: colours.textSecondary,
            fontSize: typography.sizes.sm,
          }}
        >
          ▾
        </span>
      </div>
      <noscript>
        <button type="submit">Show</button>
      </noscript>
    </form>
  )
}
