BEGIN;

-- Website visibility changes leave pending Facebook posts alone.
DROP TRIGGER facebook_vehicle_withdrawn ON "Vehicle";
CREATE TRIGGER facebook_vehicle_withdrawn AFTER UPDATE OF status,"soldDate" ON "Vehicle"
  FOR EACH ROW WHEN (NEW.status NOT IN ('AVAILABLE','RESERVED') OR NEW."soldDate" IS NOT NULL)
  EXECUTE FUNCTION cancel_vehicle_facebook_posts();

CREATE OR REPLACE FUNCTION cancel_vehicle_facebook_posts() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'Sale' THEN target_id := NEW."vehicleId"; ELSE target_id := NEW.id; END IF;
  UPDATE "FacebookPublication" SET state='cancelled', token=NULL, "leaseUntil"=NULL,
    detail='A viatura deixou de estar à venda.'
    WHERE "vehicleId"=target_id AND state IN ('waiting','queued','preparing','failed');
  RETURN NEW;
END $$;

COMMIT;
