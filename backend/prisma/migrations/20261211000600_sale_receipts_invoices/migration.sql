BEGIN;
ALTER TABLE "Sale" ADD COLUMN "financeExpected" DECIMAL(12,2) CHECK ("financeExpected" >= 0);

CREATE TABLE "SaleReceipt" (
  "id" TEXT PRIMARY KEY,
  "saleId" TEXT NOT NULL REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" DECIMAL(12,2) NOT NULL CHECK ("amount" > 0),
  "receivedOn" DATE NOT NULL,
  "method" TEXT NOT NULL CHECK ("method" IN ('TRANSFER','CARD','CASH','OTHER')),
  "payer" TEXT NOT NULL CHECK ("payer" IN ('CUSTOMER','LENDER')),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('PAYMENT','DEPOSIT')),
  "reference" TEXT,
  "recordedBy" TEXT NOT NULL,
  "recordedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "voidedAt" TIMESTAMP(3),
  "voidedBy" TEXT,
  "voidReason" TEXT
);
CREATE INDEX "SaleReceipt_saleId_receivedOn_idx" ON "SaleReceipt"("saleId","receivedOn");

CREATE TABLE "SaleInvoice" (
  "saleId" TEXT PRIMARY KEY REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','VERIFY','LINKED')),
  "officialNumber" TEXT,
  "numberKey" TEXT UNIQUE,
  "pdf" BYTEA,
  "linkedAt" TIMESTAMP(3),
  "linkedBy" TEXT,
  CHECK (("status" = 'LINKED') = ("officialNumber" IS NOT NULL)
     AND ("status" = 'LINKED') = ("numberKey" IS NOT NULL)
     AND ("status" = 'LINKED') = ("pdf" IS NOT NULL))
);
-- New sales reserve their one issuance key atomically. Historical sales can link
-- an existing invoice manually but must never become automatic issuance jobs.
CREATE FUNCTION reserve_sale_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "SaleInvoice" ("saleId") VALUES (NEW."id");
  RETURN NEW;
END $$;
CREATE TRIGGER reserve_sale_invoice AFTER INSERT ON "Sale"
FOR EACH ROW EXECUTE FUNCTION reserve_sale_invoice();

ALTER TABLE "SaleReceipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SaleInvoice" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "SaleReceipt", "SaleInvoice" FROM PUBLIC;
DO $$
DECLARE client_role text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = client_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE "SaleReceipt", "SaleInvoice" FROM %I', client_role);
    END IF;
  END LOOP;
END $$;
COMMIT;
