// Style tokens for the shared table styles (Dashboard.module.css), used by the
// document history. The dashboard they were made for retired in refocus 4H.6.
import type { CSSProperties } from 'react'
import { colours, typography, spacing } from '@/lib/design-system'

export const dashboardTokens = {
  '--dash-text': colours.textPrimary,
  '--dash-secondary': colours.textSecondary,
  '--dash-surface': colours.surface,
  '--dash-background': colours.background,
  '--dash-border': colours.border,
  '--dash-navy': colours.navy,
  '--dash-red': colours.red,
  '--dash-red-bg': colours.redBg,
  '--dash-amber': colours.amber,
  '--dash-amber-bg': colours.amberBg,
  '--dash-green': colours.green,
  '--dash-green-bg': colours.greenBg,
  '--dash-font': typography.fontFamily,
  '--dash-lg': typography.sizes.lg,
  '--dash-base': typography.sizes.base,
  '--dash-sm': typography.sizes.sm,
  '--dash-xs': typography.sizes.xs,
  '--dash-light': typography.weights.light,
  '--dash-medium': typography.weights.medium,
  '--dash-s1': spacing[1],
  '--dash-s2': spacing[2],
  '--dash-s3': spacing[3],
  '--dash-s4': spacing[4],
} as CSSProperties
