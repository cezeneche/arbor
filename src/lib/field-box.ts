// One box for the fields people type into or choose from on a page, so a
// search bar and the dropdown beside or below it match (owner, 25 December
// 2026). Values come from the design system.
import { colours, typography } from '@/lib/design-system'

export const fieldBox = {
  height: '44px',
  padding: '10px 12px',
  fontSize: typography.sizes.base,
  fontWeight: typography.weights.light,
  color: colours.textPrimary,
  backgroundColor: colours.surface,
  border: `1px solid ${colours.border}`,
  borderRadius: '4px',
  boxSizing: 'border-box' as const,
}
