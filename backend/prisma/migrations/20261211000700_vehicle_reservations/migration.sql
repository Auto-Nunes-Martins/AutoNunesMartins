BEGIN;
CREATE TABLE "VehicleReservation" (
  id TEXT PRIMARY KEY,
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "customerId" TEXT NOT NULL REFERENCES "Customer"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "priorStatus" "VehicleStatus" NOT NULL,
  deposit DECIMAL(12,2) NOT NULL CHECK(deposit >= 0),
  "receivedOn" DATE,
  method TEXT CHECK(method IN ('TRANSFER','CARD','CASH','OTHER')),
  reference TEXT,
  "recordedBy" TEXT NOT NULL, "recordedByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "closedAt" TIMESTAMP(3), "closedBy" TEXT, "closureReason" TEXT,
  "saleId" TEXT UNIQUE REFERENCES "Sale"(id) ON DELETE SET NULL ON UPDATE CASCADE,
  CHECK ((deposit > 0) = ("receivedOn" IS NOT NULL) AND (deposit > 0) = (method IS NOT NULL))
);
CREATE UNIQUE INDEX "VehicleReservation_one_open" ON "VehicleReservation"("vehicleId") WHERE "closedAt" IS NULL;
CREATE INDEX "VehicleReservation_customerId_idx" ON "VehicleReservation"("customerId");
ALTER TABLE "VehicleReservation" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "VehicleReservation" FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON "VehicleReservation" FROM anon; END IF;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON "VehicleReservation" FROM authenticated; END IF;
END $$;
COMMIT;
