BEGIN;
CREATE TABLE "VehicleCreationRequest" (
    "actorId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "vehicleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VehicleCreationRequest_pkey" PRIMARY KEY ("actorId", "key")
);
ALTER TABLE "VehicleCreationRequest" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON "VehicleCreationRequest" FROM anon;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON "VehicleCreationRequest" FROM authenticated;
  END IF;
END $$;
COMMIT;
