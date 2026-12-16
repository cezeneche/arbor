-- Refocus 4G.1: a share freezes the typed facts that went out with its records.
-- Additive. Existing shares get an empty list and show no facts, exactly what
-- they froze.
ALTER TABLE "SharedExport" ADD COLUMN "factIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
