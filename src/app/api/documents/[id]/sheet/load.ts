// The signed-in organisation's spreadsheet document and its bytes, for the
// sheet preview and save routes.
import { prisma } from '@/lib/prisma'
import { fetchDocumentAsBase64 } from '@/lib/storage-retrieval'
import { tableKindOf, tableKindOfFile } from '@/lib/sheets/read-sheet'
import { MIME } from '@/lib/upload/file-kinds'
import type { TableKind } from '@/lib/extraction/table-reader'

export type LoadedSheet =
  | {
      document: { id: string; documentType: string; status: string; blobUrl: string }
      kind: TableKind
      bytes: () => Promise<Uint8Array>
    }
  | { error: string; code: string; status: number }

export async function loadSheetDocument(documentId: string, entityId: string): Promise<LoadedSheet> {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, entityId: true, documentType: true, status: true, blobUrl: true, fileType: true },
  })
  if (!document) return { error: 'Document not found', code: 'NOT_FOUND', status: 404 }
  if (document.entityId !== entityId) return { error: 'Access denied', code: 'FORBIDDEN', status: 403 }
  let cached: Uint8Array | null = null
  const bytes = async () => {
    if (!cached) {
      const { base64 } = await fetchDocumentAsBase64(document.blobUrl)
      cached = new Uint8Array(Buffer.from(base64, 'base64'))
    }
    return cached
  }
  // Plain text is a table only when it is fixed-width: that needs its contents.
  const kind =
    tableKindOf(document.fileType) ??
    (document.fileType === MIME.txt ? tableKindOfFile(MIME.txt, await bytes()) : null)
  if (!kind) return { error: 'This document is not a spreadsheet.', code: 'NOT_A_SHEET', status: 400 }
  return { document, kind, bytes }
}
