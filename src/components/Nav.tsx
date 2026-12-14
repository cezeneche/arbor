'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { colours, typography, spacing, onNavy } from '@/lib/design-system'
import { getNavLinks, isLinkActive } from '@/lib/nav'
import { workspaceLinkActive, workspaceLinks } from '@/lib/workspace/workspace'
import shellStyles from './PortalShell.module.css'

export function Nav({
  entityName,
  entityType = 'SUPPLIER',
  recordCount,
  showCbam = false,
  isPlatformAdmin = false,
  workspace = false,
}: {
  entityName: string
  entityType?: 'SUPPLIER' | 'BUYER'
  recordCount?: number
  showCbam?: boolean
  isPlatformAdmin?: boolean
  /** The new workspace menu (refocus 4H), while its owner previews it. */
  workspace?: boolean
}) {
  const pathname = usePathname()
  const links = workspace
    ? workspaceLinks({ isPlatformAdmin })
    : getNavLinks(entityType, { showCbam, isPlatformAdmin })
  const isActive = workspace ? workspaceLinkActive : isLinkActive

  return (
    <nav
      className={shellStyles.nav}
      style={{
        backgroundColor: colours.navy,
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        overflowY: 'auto',
      }}
    >
      {/* Wordmark + entity */}
      <div style={{ padding: `${spacing[3]} ${spacing[2]} ${spacing[2]}` }}>
        <div
          style={{
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.medium,
            color: onNavy.text,
            letterSpacing: typography.tracking.tight,
            marginBottom: '6px',
          }}
        >
          arbor
        </div>
        <div
          style={{
            fontSize: typography.sizes.xs,
            fontWeight: typography.weights.light,
            color: onNavy.textMuted,
            letterSpacing: typography.tracking.wide,
            textTransform: 'uppercase',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {entityName}
        </div>
      </div>

      <div style={{ height: '1px', backgroundColor: onNavy.divider, margin: `0 ${spacing[2]}` }} />

      {/* Navigation links */}
      <div className={shellStyles.links} style={{ paddingTop: spacing[1] }}>
        {links.map(link => {
          const active = isActive(link, pathname)
          return (
            <Link
              key={link.href}
              href={link.href}
              style={{
                display: 'block',
                padding: '9px 20px',
                fontSize: typography.sizes.sm,
                fontWeight: active ? typography.weights.medium : typography.weights.light,
                color: active ? onNavy.text : onNavy.textSubtle,
                textDecoration: 'none',
                backgroundColor: active ? onNavy.activeBg : 'transparent',
                borderLeft: active ? `2px solid ${onNavy.activeBorder}` : '2px solid transparent',
                letterSpacing: typography.tracking.normal,
              }}
            >
              {link.label}
            </Link>
          )
        })}
      </div>

      {/* Footer */}
      <div
        className={shellStyles.navFooter}
        style={{
          padding: spacing[2],
          borderTop: `1px solid ${onNavy.divider}`,
        }}
      >
        {recordCount !== undefined && (
          <div
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.light,
              color: onNavy.textFaint,
              marginBottom: spacing[1],
              letterSpacing: typography.tracking.wide,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {recordCount.toLocaleString()} records
          </div>
        )}
        <button
          onClick={() => signOut({ callbackUrl: '/login' })}
          style={{
            width: '100%',
            padding: '7px 12px',
            fontSize: typography.sizes.xs,
            fontWeight: typography.weights.light,
            color: onNavy.textMuted,
            backgroundColor: 'transparent',
            border: `1px solid ${onNavy.border}`,
            borderRadius: '3px',
            cursor: 'pointer',
            textAlign: 'left' as const,
            letterSpacing: typography.tracking.wide,
          }}
        >
          Sign out
        </button>
      </div>
    </nav>
  )
}
