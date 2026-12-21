// Existing document links open the history on the Inbox (refocus 4H.6).
import { redirect } from 'next/navigation'
import { newAddressFor } from '@/lib/workspace/workspace'

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  redirect(
    newAddressFor(
      '/documents',
      new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string')),
    )!,
  )
}
