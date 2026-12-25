// Uploads now live on Documents (refocus 4H.6, 4H.10), with everything this page
// showed: the upload form, the email address, notices and the document history.
import { redirect } from 'next/navigation'
import { newAddressFor } from '@/lib/workspace/workspace'

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  redirect(
    newAddressFor(
      '/upload',
      new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === 'string')),
    )!,
  )
}
