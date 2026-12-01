-- Safe operator projections. Invoker security preserves existing table grants and forced RLS.
CREATE SCHEMA inspection;
REVOKE ALL ON SCHEMA inspection FROM PUBLIC;
CREATE VIEW inspection.users WITH (security_invoker = true) AS
  SELECT id, email, status, "emailVerifiedAt", "createdAt", "updatedAt" FROM public."User";
CREATE VIEW inspection.merchants WITH (security_invoker = true) AS
  SELECT id, name, status, "createdAt", "updatedAt" FROM public."Merchant";
CREATE VIEW inspection.memberships WITH (security_invoker = true) AS
  SELECT id, "tenantId", "userId", "roleId", status, "createdAt", "updatedAt" FROM public."MerchantMembership";
CREATE VIEW inspection.roles WITH (security_invoker = true) AS
  SELECT id, name, scope FROM public."Role";
CREATE VIEW inspection.sessions WITH (security_invoker = true) AS
  SELECT id, "userId", "mfaKind", "authenticatedAt", "expiresAt", "revokedAt", "createdAt", "updatedAt" FROM public."Session";
CREATE VIEW inspection.audit_logs WITH (security_invoker = true) AS
  SELECT id, "actorId", "tenantId", action, "entityId", "requestId", "createdAt" FROM public."AuditLog";
REVOKE ALL ON ALL TABLES IN SCHEMA inspection FROM PUBLIC;
-- A separately provisioned inspection role receives only explicit SELECT grants after migration.
-- Password hashes, OTP material, refresh/reset tokens and TOTP secrets are never projected.
