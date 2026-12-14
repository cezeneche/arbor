// The original file, for the organisation that owns it (refocus 4F.4), so a
// value can be shown where it was read. Served through Arbor so the ownership
// check always runs, typed by its own bytes, never cached. Only a PDF or a
// picture is shown in the page; anything else is sent as a download.
import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-helpers'
import { getSessionUser } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { fetchDocumentBytes } from '@/lib/storage-retrieval'
import { classifyFile } from '@/lib/upload/file-kinds'

const INLINE = new Set(['pdf', 'jpeg', 'png'])

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireAuth()
  if (!session) return response!
  const entityId = getSessionUser(session).entityId as string
  const { id } = await params

  const document = await prisma.document.findFirst({
    where: { id, entityId },
    select: { blobUrl: true, fileName: true },
  })
  if (!document) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  const bytes = await fetchDocumentBytes(document.blobUrl)
  const kind = classifyFile(new Uint8Array(bytes))
  const inline = 'kind' in kind && INLINE.has(kind.kind)
  const name = document.fileName.replace(/[^\w.\- ]/g, '_')
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': inline && 'mime' in kind ? kind.mime : 'application/octet-stream',
      'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${name}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}
