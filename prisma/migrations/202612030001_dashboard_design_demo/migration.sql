-- Isolated Figma fixtures; no users, tenant records or financial domain tables are changed.
CREATE TABLE "DashboardDesignDemo" (
  id varchar(80) PRIMARY KEY,
  payload jsonb NOT NULL,
  checksum varchar(64) NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(3) NOT NULL DEFAULT now()
);
ALTER TABLE "DashboardDesignDemo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DashboardDesignDemo" FORCE ROW LEVEL SECURITY;
CREATE POLICY dashboard_demo_read ON "DashboardDesignDemo" FOR SELECT
  USING ((SELECT app_private.platform_allowed()));
REVOKE ALL ON "DashboardDesignDemo" FROM PUBLIC;
GRANT SELECT ON "DashboardDesignDemo" TO xelen_app;
