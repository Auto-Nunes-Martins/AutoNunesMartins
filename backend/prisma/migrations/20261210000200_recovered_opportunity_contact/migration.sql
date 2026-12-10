-- Historical notices can prove a request existed after the original address expired.
ALTER TABLE "Opportunity" ALTER COLUMN "buyerEmail" DROP NOT NULL;
