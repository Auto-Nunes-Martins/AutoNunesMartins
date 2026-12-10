CREATE TABLE "TeamRoleChange" (
  "id" TEXT PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "previous" "Role" NOT NULL,
  "role" "Role" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE "TeamRoleChange" ENABLE ROW LEVEL SECURITY;

-- Clerk sessions go through the CRM API. Only the server provisions identities and edits roles.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "User" FROM PUBLIC;
DO $$
DECLARE client_role text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = client_role) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "User" FROM %I', client_role);
      EXECUTE format('REVOKE ALL ON TABLE "TeamRoleChange" FROM %I', client_role);
    END IF;
  END LOOP;
END $$;
