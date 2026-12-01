# Neon PostgreSQL integration

## Environments and scope

Neon organization `org-green-butterfly-98996979`, project `tiny-unit-42456338`, region `aws-us-east-1`, PostgreSQL 18. PostgreSQL is the only Neon service used. NestJS still owns authentication, MFA, sessions, authorization, HTTP APIs and the email outbox. No managed Better Auth, Data API, Functions, storage or serverless database driver is installed.

| Environment           | Location                                       | Configuration                        |
| --------------------- | ---------------------------------------------- | ------------------------------------ |
| Local development     | Existing native `xelen_dev`, port 55432        | ignored `.env`                       |
| Automated local tests | Existing isolated `xelen_test`, port 55432     | existing TEST_DATABASE_URL variables |
| Cloud staging         | Neon `staging`, `br-damp-feather-bbmimeif`     | ignored `.env.neon.staging`          |
| Production database   | Neon `production`, `br-silent-forest-bb2ys6pu` | ignored `.env.neon.production`       |

Production was inspected read-only before changes: only the public schema existed, with zero user tables or application data. Staging was created from that empty branch before production migrations. No local users, sessions, test merchants or development seeds are copied into either cloud database. Fixture accounts are allowed only on staging.

A secure snapshot of the original environment files is in ignored `.local/backups/neon-20261130-094212`, with directory mode 0700 and files 0600. The original local `.env` and its auth secrets remain unchanged. Staging retains the existing application keys for this integration preview; production does not copy those keys. Its deployment must supply independent authentication/HMAC/encryption secrets before the first production account is created.

## CLI and generated configuration

Global CLI installation failed with EACCES at `/usr/local/lib/node_modules/neon`. The approved npx fallback runs CLI 9.10.0. Browser login succeeded; credentials remain in the CLI's private credential store, never in repository files.

```sh
npx --yes neon@9.10.0 --version
npx --yes neon@9.10.0 login
```

The equivalent safe initialization sequence was used from the backend root:

```sh
npx --yes neon@9.10.0 init -y \
  --org-id org-green-butterfly-98996979 \
  --project-id tiny-unit-42456338 \
  --branch production --services postgres \
  --no-agent-setup --no-link

npx --yes neon@9.10.0 link -y \
  --org-id org-green-butterfly-98996979 \
  --project-id tiny-unit-42456338 \
  --branch production --no-env-pull

npx --yes neon@9.10.0 config plan --branch production
npx --yes neon@9.10.0 deploy --branch production --no-env-pull
```

Agent setup was skipped during init because the requested `neon` and `neon-postgres` skills were already installed locally and consulted. No existing Figma MCP configuration was changed. Init's automatic link/env pull was deliberately separated to preserve `.env`; scoped connection-string retrieval populated separate ignored profiles. Both plan and deploy reported PostgreSQL only, no conflicts, no settings changes and no additional services. Postgres already existed, so this was correctly a no-op service deployment. `neon.ts` contains only `defineConfig({})`. The generated generic future-branch TTL and Auth toggle were removed before deployment.

`.neon`, cloud environment files, credentials, agent tooling, backups and local diagnostics are ignored. `@neon/config` 1.14.8 is a development dependency for the policy file. Init's unused `@neon/env` package was removed.

## Driver, TLS and pooling

The existing `pg` / `@prisma/adapter-pg` implementation remains. Cloud runtime uses the restricted `xelen_app` connection through Neon's transaction pooler (`-pooler` hostname), with an application-side pool of five and a 20-second connection timeout in these profiles. Migrations and operator tools use a separate direct hostname and privileged migration identity. `set_config(..., true)` remains inside each interactive transaction, so tenant state is not retained on a pooled backend. Staging tests exercise this actual pooled transport.

`DATABASE_URL` retains `sslmode=verify-full`. Client-side encrypted TLS and certificate authorization were checked; TLS 1.3 was observed. Neon's proxy can report `pg_stat_ssl.ssl=false` on its internal proxy-to-Postgres hop: that SQL view alone does not describe the client-to-Neon TLS connection. Verify the client TLS socket/certificate as well.

Prisma 7's native migration engine recognizes `sslmode=require&sslaccept=strict`, not pg's verify-full spelling. `prismaMigrationUrl()` maps only that spelling for CLI tooling, preserving the hostname and certificate checks. Runtime URLs are not weakened. Never use `sslaccept=accept_invalid_certs`, `sslmode=no-verify` or `rejectUnauthorized:false`.

### This Mac's IPv6 migration issue

The Neon host resolves to both IPv6 and IPv4. This Mac's native migration engine and libpq initially timed out over IPv6 (`P1001`); node-postgres's connection fallback worked. A libpq connection using the resolved IPv4 address with the original TLS hostname succeeded. The optional process-local resolver in `scripts/neon-ipv4.c` selects IPv4 for Neon hosts only. `scripts/migration-ipv4.mjs` compiles it into ignored `.local/neon` using existing Apple command-line tools and injects it only into the native migration child process when `NEON_MIGRATION_IPV4_ONLY=1`.

The generated private profiles enable that opt-in flag on this Mac. It does not edit system DNS/hosts, pin IP addresses, change TLS identity, alter the runtime driver or affect application traffic. On other operating systems it is not used. CI/release environments with working routing run the ordinary Prisma migration command. Do not remove certificate verification to work around routing.

## Profile commands

Run from the backend directory. Profile selection fails closed for a missing file, wrong project/branch label, mismatched migration host or unverified cloud TLS. The non-secret neon-targets.json registry pins the control-plane-verified branch IDs and endpoint hostnames, preventing production/staging URL swaps. Reinspect through Neon before updating that registry after an intentional endpoint/branch recreation. Inherited shell database variables cannot silently redirect a selected profile. Web processes receive blank migration/inspection credentials rather than an operator password.

```sh
# Continue developing locally, independently of Neon
npm run dev:local
npm run db:status:local
npm run db:studio:local

# Run the existing backend locally with the cloud staging database
npm run build
npm run start:staging
# or use the compiler watcher
npm run dev:staging

# Migration checks and deployments with the direct operator connection
npm run db:status:staging
npm run db:migrate:staging
npm run db:status:production
npm run db:migrate:production
```

Staging API defaults to http://127.0.0.1:4001. The local database API can remain on port 4000. The staging database label is separate from NODE_ENV: a loopback preview can use NODE_ENV=development while connecting to DATABASE_ENVIRONMENT=staging. A deployed staging server must use NODE_ENV=staging and satisfy HTTPS, provider and documentation restrictions.

The production profile intentionally cannot start until independent JWT/HMAC/encryption secrets, HTTPS frontend/CORS settings and an email provider are configured. It is a database configuration, not a completed backend deployment. Runtime Docker containers use injected backend environment variables and the existing `node dist/src/main.js` entry point; do not copy a private profile or migration credentials into an image.

## Schema and restricted roles

`xelen_app` was created through SQL with LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS and NOINHERIT, without neon_superuser membership. Do not create the runtime role with the default Console/API role action, which can confer Neon administrator privileges. Existing migrations grant only the required table/function permissions.

Application startup now rejects privileged reachable role memberships as well as direct role flags and inherited table ownership. Tenant tables retain ENABLE and FORCE RLS. No isolation policy was removed or widened. Runtime DDL, platform-role assignment and audit UPDATE/DELETE remain denied. The Neon owner is used only for operator/migration work.

Versioned migration `202611300001_inspection_views` adds security-invoker views with safe column projections, preserving underlying RLS. `xelen_inspector` has only explicit read access to these projections and the required underlying columns. Password hashes, TOTP/OTP material, refresh/reset tokens and recovery hashes are not granted. The inspection role has no privileged membership or writes. Default tenant visibility remains empty without authorized transaction context; this is RLS working, not missing records.

```sh
# Read-only metadata/count inspection and permission verification
npm run neon:database -- staging inspect
npm run neon:database -- staging verify
npm run neon:database -- production inspect
npm run neon:database -- production verify
```

The `provision` subcommand is intentionally limited to an inspected empty branch and refuses existing tables or roles; it never resets role passwords. `inspection-access` applies reviewed SELECT grants after migrations. Never use these tools to repurpose an existing production branch without review.

## Database inspection

Open [the Neon project](https://console.neon.tech/app/projects/tiny-unit-42456338), explicitly choose staging or production in the branch selector, then use Tables or SQL Editor. SQL Editor with the owner role is privileged operator access; use safe projections rather than selecting credential-bearing tables wholesale.

```sql
BEGIN READ ONLY;
SELECT id, email, status, "emailVerifiedAt", "createdAt"
FROM inspection.users ORDER BY "createdAt" DESC LIMIT 20;
SELECT id, name, status FROM inspection.merchants LIMIT 20;
SELECT id, "tenantId", "userId", "roleId", status FROM inspection.memberships LIMIT 20;
SELECT id, name, scope FROM inspection.roles;
SELECT id, "userId", "mfaKind", "expiresAt", "revokedAt" FROM inspection.sessions LIMIT 20;
SELECT id, "tenantId", action, "createdAt" FROM inspection.audit_logs
ORDER BY "createdAt" DESC LIMIT 20;
COMMIT;
```

For routine restricted inspection, connect using the private READONLY_DATABASE_URL. The inspector sees safe global identity/session metadata, while tenant/audit views continue to enforce RLS. Full platform visibility should normally go through the authenticated, audited Super Admin APIs. Direct operator SQL access needs its own organizational access/audit policy.

```sh
# Local development, existing local operator connection
npm run db:studio:local
# http://localhost:5555

# Cloud staging, dedicated read-only connection
STUDIO_PORT=5556 npm run db:studio:staging
# http://localhost:5556 — select the inspection schema/views
```

Studio was observed listening only on 127.0.0.1. No public proxy, tunnel or hosting route is configured. The runner deliberately disables production Studio. Restricted raw public tables can show a permission error when a tool asks for secret columns; use the safe inspection views/SQL above instead of widening permissions.

## Verification and delivery boundaries

Default `npm test` uses only the existing local xelen_test database and retains its exact local-host/database-name guard. Cloud verification is an explicit opt-in:

```sh
npm run test:cloud:staging
```

That suite verifies the branch's actual endpoint through the authorized Neon CLI before writing. It creates labeled staging-only fixture users, uses the real registration, email-token consumption, TOTP enrollment/verification, session, tenant and dashboard API code, and replaces only delivery with an isolated in-memory test provider. It performs no TRUNCATE, reset, db push, seed import or destructive cleanup on Neon. It verifies persistence across app restart and session revocation. Network tests have a separate five-minute deadline; local test limits remain unchanged. Staging fixture rows remain clearly labeled for inspection, and test sessions are revoked.

This is not proof of actual email/SMS delivery. Both providers are currently disabled. The unmodified native staging server returns EMAIL_UNAVAILABLE on real registration, so real mailbox-based ownership verification is blocked until an approved SMTP provider is configured. No verification token, OTP secret or authentication bypass is exposed by an application endpoint.

## Live hosting still required

Neon hosts PostgreSQL; it does not host this NestJS process. Deploy the existing Docker/NestJS backend on an approved application host such as AWS ECS/Fargate or another Node-capable host. No such resource has been provisioned. Supply the runtime URL and application secrets through the host's secret store. Supply the direct migration URL only to a release/migration job, apply the reviewed migrations once, and check readiness before routing traffic.

Set the real HTTPS API/frontend domains, exact CORS origins, credentials-enabled browser requests, secure HttpOnly cookies and CSRF headers. Vercel frontend and a backend on a different site may require SameSite=None+Secure, or a same-site custom domain/BFF to avoid third-party cookie restrictions. Do not expose a PostgreSQL connection string in a VITE_* variable. Configure trusted proxy hops for the actual ingress, keep public Swagger disabled on deployed staging/production, and use structured logs/health probes.

Before production traffic, verify backups/restore, secret-key rotation, Neon resource quotas, provider delivery, ingress/abuse controls, workload latency and independent security review. Existing SMTP outbox polling can keep a compute active when email is enabled; do not assume scale-to-zero while that worker polls the database. Financial/support/KYC/risk data sources remain intentionally unavailable until integrated.

References: [Neon roles](https://neon.com/docs/manage/roles), [Neon pooling](https://neon.com/docs/connect/connection-pooling), [Neon CLI init](https://neon.com/docs/cli/init), [Neon deployment](https://neon.com/docs/cli/deploy), [Prisma PostgreSQL transport](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql).

### Manual release workflow

`.github/workflows/database-migrations.yml` is a manual-only migration job; it has no push/PR deployment trigger. It serializes migrations per environment, pins the approved branch through the same profile/registry checks, applies the existing Prisma migration history and checks status afterward. It does not deploy the API or enable Neon services.

Before enabling it, create GitHub environments `neon-staging` and `neon-production`, require reviewers for production, and restrict permitted deployment branches. Each environment needs the non-secret variable `NEON_BRANCH_ID` plus secrets `NEON_DATABASE_URL` (restricted runtime URL) and `NEON_MIGRATION_DATABASE_URL` (direct operator URL). Missing/wrong branch metadata or secrets fail before database changes. Credentials are written only into a runner-local 0600 ignored profile, never logs or artifacts; it is removed after the job. No GitHub secrets, environment settings or workflow executions were configured during this local integration.

Cloud tests obey the normal five-registrations-per-hour/IP limit and create two accounts per run. Repeated runs within that window can correctly return 429; no cloud limiter is disabled or reset. Use an approved isolated verification branch or wait for the normal window before another full run. Share cloud credentials only through the approved secret store; a new checkout must not replace the restricted runtime URL with the owner URL from a default env pull.
