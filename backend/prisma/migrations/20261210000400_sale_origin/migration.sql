BEGIN;

CREATE TYPE "SaleOrigin" AS ENUM (
    'WEBSITE', 'WALK_IN', 'STANDVIRTUAL', 'OLX', 'SOCIAL_MEDIA',
    'REFERRAL', 'RETURNING_CUSTOMER', 'OTHER', 'UNKNOWN'
);
ALTER TABLE "Sale" ADD COLUMN "origin" "SaleOrigin" NOT NULL DEFAULT 'UNKNOWN';

-- A linked enquiry from the public form is evidence even on pre-existing sales.
UPDATE "Sale" s SET "origin" = 'WEBSITE'
FROM "Opportunity" o
WHERE o."saleId" = s."id"
  AND EXISTS (SELECT 1 FROM "OpportunityEvent" e WHERE e."opportunityId" = o."id" AND e."kind" = 'WEB');

CREATE INDEX "Sale_origin_cancelledAt_saleDate_idx" ON "Sale" ("origin", "cancelledAt", "saleDate");
COMMIT;
