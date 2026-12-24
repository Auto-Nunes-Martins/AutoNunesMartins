BEGIN;

ALTER TABLE "Vehicle" ADD COLUMN "webPublishedAt" TIMESTAMP(3);

-- A save while published also logs true. Use the first approval after the
-- last withdrawal, leaving listings without evidence undated and untouched.
WITH events AS (
  SELECT "entityId", "createdAt",
         count(*) FILTER (WHERE metadata->'webPublished' = 'false'::jsonb)
           OVER (PARTITION BY "entityId" ORDER BY "createdAt" DESC, id DESC) AS withdrawals
  FROM "ActivityLog"
  WHERE "entityType" = 'vehicle' AND type = 'VEHICLE_UPDATED'
    AND jsonb_typeof(metadata->'webPublished') = 'boolean'
), publications AS (
  SELECT "entityId", min("createdAt") AS published
  FROM events WHERE withdrawals = 0 GROUP BY "entityId"
)
UPDATE "Vehicle" v SET "webPublishedAt" = p.published
FROM publications p WHERE v.id = p."entityId" AND v."webPublished";

-- Cover both CRM write paths and direct imports, including during rollout.
CREATE FUNCTION track_vehicle_web_publication() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT NEW."webPublished" THEN
    NEW."webPublishedAt" := NULL;
  ELSIF TG_OP = 'INSERT' OR NOT OLD."webPublished" THEN
    NEW."webPublishedAt" := statement_timestamp() AT TIME ZONE 'UTC';
  ELSE
    NEW."webPublishedAt" := OLD."webPublishedAt";
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER vehicle_web_publication_date
  BEFORE INSERT OR UPDATE OF "webPublished" ON "Vehicle"
  FOR EACH ROW EXECUTE FUNCTION track_vehicle_web_publication();

COMMIT;
