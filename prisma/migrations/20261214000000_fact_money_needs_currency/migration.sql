-- A money fact must carry its currency (follow-up to 20261210000000_typed_records).
--
-- That migration's check tested the currency with a regular expression only.
-- On a NULL currency the match is NULL, the MONEY branch is NULL, and a CHECK
-- passes when its result is NULL, so money with no currency was accepted.
-- Found by the 4C.3 database tests. The writer already refuses it; this makes
-- the database refuse it too. Nothing writes facts yet, so no row is affected.

ALTER TABLE "Fact" DROP CONSTRAINT "Fact_value_matches_type";

ALTER TABLE "Fact" ADD CONSTRAINT "Fact_value_matches_type" CHECK (
  ("valueType" IN ('TEXT', 'IDENTIFIER', 'CODE')
    AND "valueText" IS NOT NULL AND "valueDate" IS NULL AND "valueAmount" IS NULL
    AND "currency" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'DATE'
    AND "valueDate" IS NOT NULL AND "valueText" IS NULL AND "valueAmount" IS NULL
    AND "currency" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'MONEY'
    AND "valueAmount" IS NOT NULL
    AND "currency" IS NOT NULL AND "currency" ~ '^[A-Z]{3}$'
    AND "valueText" IS NULL AND "valueDate" IS NULL AND "valueBoolean" IS NULL)
  OR ("valueType" = 'BOOLEAN'
    AND "valueBoolean" IS NOT NULL AND "valueText" IS NULL AND "valueDate" IS NULL
    AND "valueAmount" IS NULL AND "currency" IS NULL)
);
