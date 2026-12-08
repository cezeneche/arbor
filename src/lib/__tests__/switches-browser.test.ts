/**
 * @jest-environment jsdom
 */

// The switch list is read by browser code too (the menu, the Home page, the
// public footer), so it must load without Next's server module. Only the
// proxy's response builder (switches-proxy.ts) needs that.

it('loads in a browser environment', async () => {
  const switches = await import('@/lib/switches')
  expect(Array.isArray(switches.PARKED)).toBe(true)
  expect(switches.visibleLinks([{ href: '/dashboard' }])).toEqual([{ href: '/dashboard' }])
})
