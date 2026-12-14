-- Column mappings a person confirmed, one per sheet layout (refocus 4B.5).
--
-- Additive: one new table. The next file with the same headings is read with
-- the mapping its organisation confirmed; a file whose headings differ is
-- another layout. Private to its organisation, like everything else.

-- CreateTable
CREATE TABLE "LayoutMapping" (
    "id" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL,
    "layoutKey" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LayoutMapping_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LayoutMapping_ownerEntityId_documentType_layoutKey_isActive_idx" ON "LayoutMapping"("ownerEntityId", "documentType", "layoutKey", "isActive");

-- AddForeignKey
ALTER TABLE "LayoutMapping" ADD CONSTRAINT "LayoutMapping_ownerEntityId_fkey" FOREIGN KEY ("ownerEntityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LayoutMapping" ADD CONSTRAINT "LayoutMapping_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "LayoutMapping" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "LayoutMapping" FROM anon, authenticated;
  END IF;
END $$;
