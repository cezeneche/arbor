-- Records that hold more than numbers (refocus 4C.2).
--
-- The design the owner approved on 9 December 2026 (docs/design/typed-records.md):
-- six new tables beside DataRecord, which keeps its shape and gains one nullable
-- column, eventId. Nothing is backfilled; every existing record has no event
-- and keeps today's supersession rule.
--
-- Event   one line, row or period, as one document records it
-- Fact    one typed value that is not a measurement (text, date, code, money...)
-- Party, Product, Site   what one organisation knows, private to it
-- Alias   another way a document writes one of those, confirmed by a person
--
-- Certified rows are never edited or deleted: a correction supersedes, a
-- withdrawal is a chain entry plus isActive = false. So the links that tie a
-- value to its source refuse deletion (ON DELETE RESTRICT).

-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('METER_PERIOD', 'INVOICE_LINE', 'DELIVERY_LINE', 'PURCHASE', 'IMPORT_ITEM', 'SPREADSHEET_ROW', 'OTHER');

-- CreateEnum
CREATE TYPE "FactValueType" AS ENUM ('TEXT', 'DATE', 'IDENTIFIER', 'CODE', 'MONEY', 'BOOLEAN');

-- CreateEnum
CREATE TYPE "AliasKind" AS ENUM ('PARTY', 'PRODUCT', 'SITE');

-- AlterTable
ALTER TABLE "DataRecord" ADD COLUMN     "eventId" TEXT;

-- CreateTable
CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "documentId" TEXT,
    "lineIndex" INTEGER,
    "kind" "EventKind" NOT NULL,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "identity" TEXT NOT NULL,
    "partyId" TEXT,
    "productId" TEXT,
    "siteId" TEXT,
    "sourceRef" JSONB,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedById" TEXT NOT NULL,
    "supersededById" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fact" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "documentId" TEXT,
    "eventId" TEXT,
    "name" TEXT NOT NULL,
    "valueType" "FactValueType" NOT NULL,
    "valueText" TEXT,
    "valueDate" TIMESTAMP(3),
    "valueAmount" DECIMAL(20,4),
    "currency" TEXT,
    "valueBoolean" BOOLEAN,
    "sourceText" TEXT,
    "sourceRef" JSONB,
    "confidenceScore" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "trustTier" "TrustTier" NOT NULL,
    "extractionMethod" "ExtractionMethod" NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedById" TEXT NOT NULL,
    "supersededById" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,

    CONSTRAINT "Fact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Party" (
    "id" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "identifiers" JSONB NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Site" (
    "id" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "meterRefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Site_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alias" (
    "id" TEXT NOT NULL,
    "ownerEntityId" TEXT NOT NULL,
    "kind" "AliasKind" NOT NULL,
    "targetId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "auditHash" TEXT NOT NULL,

    CONSTRAINT "Alias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Event_entityId_isActive_idx" ON "Event"("entityId", "isActive");

-- CreateIndex
CREATE INDEX "Event_entityId_identity_isActive_idx" ON "Event"("entityId", "identity", "isActive");

-- CreateIndex
CREATE INDEX "Event_documentId_idx" ON "Event"("documentId");

-- CreateIndex
CREATE INDEX "Event_partyId_idx" ON "Event"("partyId");

-- CreateIndex
CREATE INDEX "Event_productId_idx" ON "Event"("productId");

-- CreateIndex
CREATE INDEX "Event_siteId_idx" ON "Event"("siteId");

-- CreateIndex
CREATE INDEX "Fact_entityId_isActive_idx" ON "Fact"("entityId", "isActive");

-- CreateIndex
CREATE INDEX "Fact_entityId_name_isActive_idx" ON "Fact"("entityId", "name", "isActive");

-- CreateIndex
CREATE INDEX "Fact_documentId_idx" ON "Fact"("documentId");

-- CreateIndex
CREATE INDEX "Fact_eventId_idx" ON "Fact"("eventId");

-- CreateIndex
CREATE INDEX "Party_ownerEntityId_isActive_idx" ON "Party"("ownerEntityId", "isActive");

-- CreateIndex
CREATE INDEX "Party_ownerEntityId_name_idx" ON "Party"("ownerEntityId", "name");

-- CreateIndex
CREATE INDEX "Product_ownerEntityId_isActive_idx" ON "Product"("ownerEntityId", "isActive");

-- CreateIndex
CREATE INDEX "Product_ownerEntityId_code_idx" ON "Product"("ownerEntityId", "code");

-- CreateIndex
CREATE INDEX "Site_ownerEntityId_isActive_idx" ON "Site"("ownerEntityId", "isActive");

-- CreateIndex
CREATE INDEX "Alias_ownerEntityId_kind_text_idx" ON "Alias"("ownerEntityId", "kind", "text");

-- CreateIndex
CREATE INDEX "Alias_targetId_idx" ON "Alias"("targetId");

-- CreateIndex
CREATE INDEX "DataRecord_eventId_idx" ON "DataRecord"("eventId");

-- AddForeignKey
ALTER TABLE "DataRecord" ADD CONSTRAINT "DataRecord_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_supersededById_fkey" FOREIGN KEY ("supersededById") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_supersededById_fkey" FOREIGN KEY ("supersededById") REFERENCES "Fact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Party" ADD CONSTRAINT "Party_ownerEntityId_fkey" FOREIGN KEY ("ownerEntityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_ownerEntityId_fkey" FOREIGN KEY ("ownerEntityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Site" ADD CONSTRAINT "Site_ownerEntityId_fkey" FOREIGN KEY ("ownerEntityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alias" ADD CONSTRAINT "Alias_ownerEntityId_fkey" FOREIGN KEY ("ownerEntityId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alias" ADD CONSTRAINT "Alias_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A fact holds its value in the one column its type names, and nothing in the
-- others. Money carries an ISO 4217 code and is never converted.
ALTER TABLE "Fact" ADD CONSTRAINT "Fact_value_matches_type" CHECK (
  ("valueType" IN ('TEXT', 'IDENTIFIER', 'CODE')
    AND "valueText" IS NOT NULL AND "valueDate" IS NULL AND "valueAmount" IS NULL
    AND "currency" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'DATE'
    AND "valueDate" IS NOT NULL AND "valueText" IS NULL AND "valueAmount" IS NULL
    AND "currency" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'MONEY'
    AND "valueAmount" IS NOT NULL AND "currency" ~ '^[A-Z]{3}$'
    AND "valueText" IS NULL AND "valueDate" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'BOOLEAN'
    AND "valueBoolean" IS NOT NULL AND "valueText" IS NULL AND "valueDate" IS NULL
    AND "valueAmount" IS NULL AND "currency" IS NULL)
);

ALTER TABLE "Fact" ADD CONSTRAINT "Fact_confidence_in_range" CHECK ("confidenceScore" BETWEEN 0 AND 1);

-- A period never ends before it starts; a line's place is never negative.
ALTER TABLE "Event" ADD CONSTRAINT "Event_period_in_order" CHECK (
  "periodStart" IS NULL OR "periodEnd" IS NULL OR "periodEnd" >= "periodStart"
);
ALTER TABLE "Event" ADD CONSTRAINT "Event_line_index_not_negative" CHECK ("lineIndex" IS NULL OR "lineIndex" >= 0);

-- Row-level security, as on every table (scripts/ci/check-row-level-security.mjs).
ALTER TABLE "Event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Fact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Party" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Product" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Site" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Alias" ENABLE ROW LEVEL SECURITY;

-- Supabase's Data API roles get nothing on the new tables. The default
-- privileges revoked in 20261107000000_revoke_data_api_grants should already
-- see to it; this does not rely on them. Plain Postgres has no such roles.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "Event" FROM anon, authenticated;
    REVOKE ALL ON "Fact" FROM anon, authenticated;
    REVOKE ALL ON "Party" FROM anon, authenticated;
    REVOKE ALL ON "Product" FROM anon, authenticated;
    REVOKE ALL ON "Site" FROM anon, authenticated;
    REVOKE ALL ON "Alias" FROM anon, authenticated;
  END IF;
END $$;
