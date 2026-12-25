// The old home (refocus 4H.6, 4H.10): its tasks, deadlines and saved data now live
// on the Overview, and a search on it goes to Records.
import { redirect } from 'next/navigation'
import { newAddressFor } from '@/lib/workspace/workspace'

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  redirect(
    newAddressFor(
      '/dashboard',
      new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string')),
    )!,
  )
}
