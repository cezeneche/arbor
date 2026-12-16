-- A document's file fingerprint, and the earlier document it repeats (refocus 4E.9).
--
-- Additive: two nullable columns and an index. Existing documents are filled in
-- afterwards by the fill-content-hashes job, from storage; nothing here
-- rewrites a row.

-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "contentHash" TEXT,
ADD COLUMN     "repeatOf" TEXT;

-- CreateIndex
CREATE INDEX "Document_entityId_contentHash_idx" ON "Document"("entityId", "contentHash");

