import { visibleLinks } from '@/lib/switches'

// Settings → Logs & access: the read-only tools kept off the main navigation.
// Access control is listed for every organisation: it is where a supplier sees
// which buyers can read which records and revokes that access (PRD §21.1), and a
// buyer can share its own records the same way.

export interface SettingsLink {
  href: string
  label: string
  desc: string
}

export function logsAndAccessLinks(entityType: 'SUPPLIER' | 'BUYER'): SettingsLink[] {
  // A parked screen is not linked (refocus 2.1).
  return visibleLinks([
    {
      href: '/settings/stewards',
      label: 'Who looks after what',
      desc: 'Name one person for each kind of data, so anything that needs checking goes to them.',
    },
    {
      href: '/activity',
      label: entityType === 'BUYER' ? 'Audit log' : 'Activity',
      desc: 'A time-ordered log of every action taken on your data.',
    },
    {
      href: '/access',
      label: 'Access control',
      desc: 'See which buyers can see which of your records, and remove their access.',
    },
  ])
}
