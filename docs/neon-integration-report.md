# Neon integration implementation report

Verified on 2026-11-30 (Asia/Karachi). Backend: `/Users/asad/Documents/xelen/backend`. Existing React frontend and custom authentication API contracts were preserved.

## Connection and branch results

- Global `npm install -g neon@latest`: EACCES creating `/usr/local/lib/node_modules/neon`; no permissions or system prefix changed. Approved `npx --yes neon@latest` fallback succeeded, CLI 9.10.0.
- Browser authentication completed successfully using the user's authorized Neon account. Credentials remain private; no tokens/passwords are in this report or Git.
- Organization `org-green-butterfly-98996979`, project `tiny-unit-42456338`, region `aws-us-east-1`, PostgreSQL 18, existing Free plan. No plan upgrade or extra paid service was provisioned.
- Production `br-silent-forest-bb2ys6pu` was inspected read-only before changes and rechecked before migration: one empty public schema, no user tables/data. A separate staging branch `br-damp-feather-bbmimeif` was created and validated first. Production remained untouched until staging migration/API verification succeeded.
- Postgres-only `neon.ts` reviewed; CLI plan/deploy reported a no-op, no conflicts, no changed branch settings and only Postgres. Init/link/deploy auto env-pulls were suppressed to preserve the existing local configuration. Separate authorized connection retrieval populated private cloud profiles.
- Installed/consulted local Neon overview/Postgres skills; no Figma MCP configuration was modified. No Neon managed Auth, Better Auth, Data API, Functions, Object Storage or serverless database adapter was integrated. Only `@neon/config` 1.14.8 was retained as a development dependency.

## Prisma, roles and transport

The existing pg / PrismaPg long-running backend implementation remains. Cloud runtime uses xelen_app on the transaction-pooling hostname, pool max 5 and 20000ms connect timeout. Direct migration/operator and read-only inspection credentials are separate. Runtime startup rejects direct or reachable privileged role memberships and inherited table ownership. Runtime child processes receive no operator credentials.

Both SQL-created runtime/inspection roles have NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, NOINHERIT and no privileged parent roles. Owner credentials are not used by the API. Runtime DDL, role assignment and audit UPDATE/DELETE are denied. Inspection credentials cannot read password hashes/refresh tokens or write user data. Six security-invoker views expose safe projections while preserving underlying RLS.

Client-to-Neon encryption and certificate authorization passed; TLS 1.3 was observed on both branches. Runtime URLs retain verify-full. Prisma's native migration URL uses the equivalent require+sslaccept=strict spelling through a tested helper. This Mac's IPv6 route caused initial P1001/connection timeouts; a documented opt-in migration-process-only IPv4 resolver fixed it without changing DNS, hostnames, certificate checks or runtime driver. Apple command-line tools were already present. The optional resolver is not used on Linux/production application traffic.

## Migration and catalog verification

All three reviewed migrations succeeded on cloud staging, then production, as well as the existing local development/test databases:

1. `202611270001_initial`
2. `202611270002_email_outbox`
3. `202611300001_inspection_views` (new additive safe operator views)

Existing migrations were not edited. No migration reset, destructive db push, DROP DATABASE/SCHEMA, production seed, local data import or production test-account creation occurred. Final local/staging/production CLI status reports the schema up to date. Stored migration checksums on both cloud branches match the exact local SQL files. Both cloud branches have 18 public tables, 52 indexes, 135 catalog constraints, eight RLS policies and six inspection views. All four original tenant/audit tables retain ENABLE/FORCE RLS. Application startup was separately tested to reject the Neon owner. Pooled tenant context was verified to clear after committed transactions.

Production has zero users, zero merchants and zero sessions; only migration metadata and the approved static role/permission records exist. Staging has four labeled fixture users/merchants across the initial deadline-limited run and successful retry; all fixture sessions are revoked. No production data was cloned into staging because the parent was empty when staging was created.

## API and automated verification

| Verification                                    | Result                                                 |
| ----------------------------------------------- | ------------------------------------------------------ |
| Typecheck                                       | PASS                                                   |
| ESLint                                          | PASS                                                   |
| Formatting check                                | PASS                                                   |
| Local unit/integration suite                    | PASS, 35 tests / four suites; isolated xelen_test only |
| Production build                                | PASS, Prisma client generated successfully             |
| Dependency audit                                | PASS, zero vulnerabilities                             |
| Cloud staging suite                             | PASS, one comprehensive scenario; 161.219 seconds      |
| Cloud pooled RLS/context cleanup                | PASS                                                   |
| Owner rejected by application startup           | PASS                                                   |
| Staging native GET health/live and health/ready | HTTP 200                                               |
| Native Swagger JSON                             | HTTP 200                                               |
| Native unauthenticated current-user/dashboard   | HTTP 401                                               |
| Real native registration delivery check         | HTTP 503 EMAIL_UNAVAILABLE, expected blocker           |
| Staging Prisma Studio                           | HTTP UI started, listening only on 127.0.0.1:5556      |
| Manual migration workflow                       | YAML validated; not executed on GitHub                 |

The cloud scenario checked real registration creates pending user/merchant/membership records, password-only login remains rejected before email ownership, an isolated email fixture's token is consumed through the real verification endpoint, real TOTP setup/confirmation precedes session issuance, GET /auth/me returns the verified identity/membership, own-merchant profile access succeeds, another merchant returns 404, merchant platform access returns 403, all seven Super Admin dashboard routes work with a properly enrolled TOTP fixture session, data/session restoration persists across application teardown/restart, and logout revokes access. Platform fixture roles were explicitly operator-assigned in staging test setup, never public registration.

Delivery alone was replaced by a test double in the separately invoked staging suite; no application debug/bypass endpoint was added. The first cloud run exceeded its 120-second deadline; the separate cloud limit was raised to 300 seconds without weakening assertions, and the retry passed. Sessions left by that aborted fixture run were explicitly revoked and audited. Existing upstream Jest VM/phone-metadata/pg deprecation notices remain; no lint/build/test error remains.

## Environment handling

Original `.env` and `.env.docker` remain byte-for-byte identical to the secure pre-integration backup under ignored `.local/backups/neon-20261130-094212`. README remains local and ignored. New private profile files are `.env.neon.staging` and `.env.neon.production`, mode 0600; Neon credential storage is also 0600. No existing auth key was rotated. Production requires independent signing/HMAC/encryption secrets instead of copying local keys, plus real provider/domain settings before startup.

Names only: DATABASE_ENVIRONMENT, DATABASE_URL, MIGRATION_DATABASE_URL, READONLY_DATABASE_URL, DB_POOL_MAX, DB_CONNECT_TIMEOUT_MS, NEON_PROJECT_ID, NEON_BRANCH_ID, NEON_BRANCH_NAME, NEON_MIGRATION_IPV4_ONLY, DOTENV_CONFIG_PATH, STUDIO_PORT. Existing JWT/email/SMS/cookie/CORS names remain unchanged. The non-secret branch registry rejects wrong branch/endpoint swaps and inherited shell database variables cannot redirect a selected profile.

## Commands and management

```sh
cd /Users/asad/Documents/xelen/backend
npm run dev:local
npm run start:staging
npm run db:studio:local
STUDIO_PORT=5556 npm run db:studio:staging
npm run db:status:staging
npm run db:status:production
npm run test:cloud:staging
```

The staging API is running locally on port 4001, and read-only Studio on 5556. Use [the Neon project console](https://console.neon.tech/app/projects/tiny-unit-42456338), choose the intended branch, then Tables/SQL Editor. Use inspection.users/merchants/memberships/roles/sessions/audit_logs for safe projections. Restricted inspection still honors RLS; full platform visibility normally uses authorized audited APIs. More commands, SQL examples and profile/deployment details: [neon.md](neon.md).

## Remaining requirements and limits

- Real email and SMS delivery are not configured/tested. Actual registration returns EMAIL_UNAVAILABLE; complete mailbox ownership testing is blocked until an approved SMTP provider is configured. TOTP/session/authorization were verified with isolated staging delivery fixtures, not a real mailbox/SMS.
- Neon hosts the database, not the NestJS server. An approved backend host, HTTPS API domain/ingress, exact Vercel frontend CORS origin, secure cookies/CSRF settings, independent production auth/encryption secrets, readiness/monitoring, backup/restore review and secret rotation policy are still required.
- No AWS/application host was provisioned. No frontend designs/authentication implementation changed. The existing frontend's actual API/session integration remains a separate milestone.
- Manual migration workflow requires protected GitHub environments/approval rules and environment-scoped connection secrets. No remote GitHub secrets or environment settings were configured, and no workflow execution was started.
- Cloud tests respect the normal five-registration/hour/IP limit; repeated runs can legitimately receive 429. They perform no destructive resets and preserve labeled fixture records for inspection.
- No source changes from this milestone were committed or pushed. Production readiness/compliance is not claimed.

## Files created or modified

Local ignored README was updated separately. Private environment files, backups, credentials, generated clients, binaries and logs are deliberately absent from this list.

```text
.dockerignore
.env.example
.github/workflows/database-migrations.yml
.gitignore
.prettierignore
AGENTS.md
docs/database.md
docs/dependencies.md
docs/neon-integration-report.md
docs/neon.md
docs/operations.md
jest.cloud.config.mjs
neon-targets.json
neon.ts
package-lock.json
package.json
prisma.config.ts
prisma/migrations/202611300001_inspection_views/migration.sql
scripts/db-profile.mjs
scripts/migration-ipv4.mjs
scripts/neon-database.mjs
scripts/neon-ipv4.c
src/config/database-urls.ts
src/config/environment.ts
src/infrastructure/database/database.service.ts
test/cloud/staging.cloud.ts
test/unit/database-profile.spec.ts
test/unit/database-urls.spec.ts
test/unit/security.spec.ts
```
