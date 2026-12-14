// Data (refocus 4H.3): records and typed facts, search, and data shared with
// you. Until 4H.3 builds it, it opens Records, which already holds them.
import { redirect } from 'next/navigation'

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  const query = new URLSearchParams(
    Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string'),
  )
  redirect(`/records${query.size ? `?${query}` : ''}`)
}
