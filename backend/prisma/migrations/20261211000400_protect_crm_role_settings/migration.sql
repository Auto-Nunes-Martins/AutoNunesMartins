-- Role policies in AppSetting are written only by the authenticated CRM backend.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "AppSetting" FROM PUBLIC;
DO $$
DECLARE client_role text;
BEGIN
  FOREACH client_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = client_role) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE "AppSetting" FROM %I', client_role);
    END IF;
  END LOOP;
END $$;
