// An old address (refocus 4H.10): it goes to where its contents now live,
// keeping what it was showing (src/lib/workspace/workspace.ts, newAddressFor).
import { redirect } from 'next/navigation'
import { newAddressFor } from '@/lib/workspace/workspace'

export default async function OldAddress({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  redirect(
    newAddressFor(
      '/review',
      new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string')),
    )!,
  )
}
