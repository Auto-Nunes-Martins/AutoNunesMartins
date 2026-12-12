CREATE TABLE "SaleDocument" (
  "id" TEXT PRIMARY KEY,
  "saleId" TEXT REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL, "mime" TEXT NOT NULL, "bytes" BYTEA NOT NULL, "warranty" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SaleDocument_saleId_idx" ON "SaleDocument"("saleId");
CREATE INDEX "SaleDocument_vehicleId_idx" ON "SaleDocument"("vehicleId");
ALTER TABLE "SaleDocument" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "SaleDocument" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON "SaleDocument" FROM anon; END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON "SaleDocument" FROM authenticated; END IF;
END $$;
