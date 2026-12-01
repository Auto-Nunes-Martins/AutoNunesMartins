BEGIN;
CREATE TABLE "FacebookPublication" (
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "pageId" TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('arrival','gallery','link')),
  state TEXT NOT NULL CHECK (state IN ('waiting','queued','preparing','sending','published','cancelled','failed','review')),
  "requestId" UUID NOT NULL,
  caption TEXT,
  "mediaIds" JSONB NOT NULL DEFAULT '[]',
  "dueAt" TIMESTAMPTZ(3),
  "publishedAt" TIMESTAMPTZ(3),
  "remoteId" TEXT,
  detail TEXT,
  token UUID,
  "leaseUntil" TIMESTAMPTZ(3),
  PRIMARY KEY ("vehicleId", "pageId", kind)
);
CREATE INDEX "FacebookPublication_pageId_state_dueAt_idx" ON "FacebookPublication" ("pageId",state,"dueAt");
ALTER TABLE "FacebookPublication" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "FacebookPublication" FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN REVOKE ALL ON "FacebookPublication" FROM anon; END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN REVOKE ALL ON "FacebookPublication" FROM authenticated; END IF;
END $$;

-- Once withdrawn, a pending post stays cancelled even if stock is reinstated before its due date.
CREATE FUNCTION cancel_vehicle_facebook_posts() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'Sale' THEN target_id := NEW."vehicleId"; ELSE target_id := NEW.id; END IF;
  UPDATE "FacebookPublication" SET state='cancelled', token=NULL, "leaseUntil"=NULL,
    detail='A viatura deixou de estar à venda no website.'
    WHERE "vehicleId"=target_id AND state IN ('waiting','queued','preparing','failed');
  RETURN NEW;
END $$;
CREATE TRIGGER facebook_vehicle_withdrawn AFTER UPDATE OF "webPublished",status,"soldDate" ON "Vehicle"
  FOR EACH ROW WHEN (NOT NEW."webPublished" OR NEW.status NOT IN ('AVAILABLE','RESERVED') OR NEW."soldDate" IS NOT NULL)
  EXECUTE FUNCTION cancel_vehicle_facebook_posts();
CREATE TRIGGER facebook_vehicle_sold AFTER INSERT OR UPDATE OF "vehicleId" ON "Sale"
  FOR EACH ROW WHEN (NEW."vehicleId" IS NOT NULL) EXECUTE FUNCTION cancel_vehicle_facebook_posts();
COMMIT;
