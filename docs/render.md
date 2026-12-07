# Render deployment and startup troubleshooting

The backend uses the Dockerfile's `node dist/src/main.js` command. Render supplies runtime environment variables; local `.env.neon.staging` files are deliberately excluded from the image. Leave Render's Docker Command empty unless explicitly overriding it with the same Node command. Do not use the local `start:staging` profile-file command inside this image.

## Service settings

- Runtime: Docker, Dockerfile path `./Dockerfile`, repository root as build context.
- Bind host: `HOST=0.0.0.0`. The application and container health probe both read `PORT`; Render normally supplies 10000. `EXPOSE 4000` is image metadata, not a port override.
- Set Render's HTTP Health Check Path to `/api/v1/health/ready`. The Docker HEALTHCHECK is useful for other container hosts but does not replace this Render service setting.
- The slim Debian image installs OpenSSL and CA certificates in the shared base stage, so build and runtime use the same system libraries. It retains the non-root runtime user and production-only runtime dependencies.
- Neither image build nor startup runs migrations or seeds. Operator migration credentials must not be deployed with the web service.

See [Render web services](https://render.com/docs/web-services), [Docker settings](https://render.com/docs/docker), [health checks](https://render.com/docs/health-checks) and [Prisma ORM 7 Docker guidance](https://www.prisma.io/docs/guides/v7/deployment/docker).

## First service creation

No Render service has been created yet, so there is no confirmed backend origin. Do not guess an `onrender.com` hostname or point Vercel at a placeholder.

1. Publish the reviewed deployment fixes to the backend repository before creating the service. The fixes currently remain local and uncommitted; no push or deployment has been performed.
2. In Render, choose **New → Web Service** and connect `xelencommerce/xelen-commerce-backend` on `main`.
3. Choose **Docker**. Leave Root Directory empty because this repository is already the backend root. Use `./Dockerfile`, the repository root as Docker build context, and leave Docker Command empty to use the image's start command.
4. Select the desired region and compute plan yourself. No resource or paid plan is provisioned by this setup.
5. Under Environment, use **Add variable → Import from .env** to import the private local `.env.render.staging`. The runtime uses these injected variables, not a deployed dotenv file. Leave `PORT` to Render and do not add operator/test database connections.
6. Set the health check path to `/api/v1/health/ready`, then create/deploy the web service after the source and environment are ready.
7. Copy the actual public HTTPS service origin shown by Render. Check `/api/v1/health/live` and `/api/v1/health/ready`; readiness must succeed before browser authentication is tested.
8. Configure the existing Vercel API proxy with that actual origin and the matching private proxy secret as described below, then redeploy Vercel. The backend URL is public; the proxy secret and database connection must stay private.

See [Render environment import instructions](https://render.com/docs/configure-environment-variables) for the current dashboard controls. Do not use localhost for the deployed frontend or backend origin.

## Neon staging environment

The agreed live development target is the existing Neon **staging** branch, separate from production. `NODE_ENV` controls runtime security and is distinct from the database branch label.

| Variable                                                   | Render staging value or requirement                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| NODE_ENV                                                   | `staging`                                                                                              |
| DATABASE_ENVIRONMENT                                       | `staging`                                                                                              |
| HOST                                                       | `0.0.0.0`                                                                                              |
| PORT                                                       | Use Render's supplied value                                                                            |
| API_PREFIX                                                 | `api/v1`                                                                                               |
| DATABASE_URL                                               | Existing restricted `xelen_app` URL for the verified staging endpoint, with `sslmode=verify-full`      |
| DB_CONNECT_TIMEOUT_MS                                      | `20000`, within the existing validation bounds                                                         |
| DB_POOL_MAX                                                | A bounded pool suitable for the service; existing default is 10                                        |
| FRONTEND_URL                                               | Actual HTTPS Vercel frontend origin, without a trailing slash/path                                     |
| CORS_ORIGINS                                               | Exact allowed HTTPS frontend origins, comma separated; no wildcard or localhost for a deployed runtime |
| DOCS_ENABLED                                               | `false`                                                                                                |
| EMAIL_PROVIDER                                             | `brevo`                                                                                                |
| BREVO_API_KEY                                              | Fresh backend-only key after revoking any exposed provider keys                                        |
| EMAIL_FROM / EMAIL_FROM_NAME                               | Approved verified sender / `Xelen Commerce`                                                            |
| SMS_PROVIDER                                               | `disabled` until its real provider is configured                                                       |
| REDIS_URL                                                  | Empty when Redis is not configured; never a local Redis URL on Render                                  |
| JWT_ACCESS_SECRET / JWT_REFRESH_SECRET / TOKEN_HASH_SECRET | Three distinct staging secrets, at least 64 characters each; coordinate rotation if exposed            |
| MFA_ENCRYPTION_KEY                                         | Base64 32-byte staging key; an exposed key requires controlled re-encryption, not a blind replacement  |
| COOKIE_SAME_SITE                                           | `lax` for the existing same-origin Vercel proxy                                                        |
| AUTH_PROXY_SECRET                                          | Same private server-only value as the Vercel proxy, at least 64 characters                             |

Deployment and key rotation are separate operations. Exposed credentials must be revoked or rotated privately. Rotate provider/database credentials in their dashboards and update the relevant ignored files and hosting settings. Coordinate JWT rotation with session invalidation; changing the token-hash key also invalidates refresh tokens, verification/reset tokens and recovery-code hashes. MFA encryption-key rotation requires re-encrypting existing authenticator secrets and pending encrypted outbox payloads before retiring the old key. Do not replace that key blindly or copy secret values into documentation or chat.

In Neon Connect, select the staging branch and the **xelen_app role** before copying the runtime connection. Neon is the provider name, not the required database role. A default database-owner URL such as `neondb_owner` is rejected by design. Do not make the runtime role an owner, grant BYPASSRLS, or remove its role checks to make a deploy start. See [Neon operations](neon.md) for branch verification and the separate operator migration workflow.

The pinned staging endpoint begins `ep-restless-art-bb10fxsz`; the endpoint beginning `ep-summer-sky-bbudhww5` belongs to production. Confirm both the branch and the role: changing only the username on a production URL does not select staging. Preserve the remaining hostname and verified TLS parameters from the existing staging profile rather than constructing a connection by hand.

For local development, `.env` targets `xelen_dev`; `npm run dev:staging` explicitly loads the existing ignored `.env.neon.staging` instead. That staging profile's `NODE_ENV=development` and localhost frontend origin are intentional for a backend running on this Mac. Do not copy those settings to Render. Render uses the secure staging settings above and the actual HTTPS frontend origin. Keep test and migration connection strings out of the deployed web service.

### Prepared private staging variables

The ignored `.env.render.staging` file contains the prepared Render runtime variables, including the existing staging authentication keys and a private proxy secret. It is mode 0600 and excludes test, read-only and migration/operator connections. Import it privately using Render's Environment settings; do not upload it to GitHub, paste it into chat or bake it into the Docker image. Remove obsolete localhost/operator/test variables already present in the hosted service. Leave `PORT` under Render's control.

The prepared frontend origin is `https://xelen-commerce-frontend.vercel.app`, which returned HTTP 200 during this check. Confirm this is the intended deployment before applying the variables. In Vercel, set `VITE_API_BASE_URL=/api/v1`, the actual HTTPS Render service origin as server-only `BACKEND_API_ORIGIN` (no path), and the same private `AUTH_PROXY_SECRET` from the Render file. Never prefix backend secrets with `VITE_`. Redeployment and an HTTPS cookie/session walkthrough are still required to verify the hosted integration; creating these files does not change either hosting service.

The current keys were retained at the user's request for deployment checking. This is not a completed credential-rotation operation; the exposure and coordinated rotation requirements above remain applicable.

## Reading a failure

The original failure log showed a successful Docker build and Nest route registration, followed by a generic startup failure and exit 1. That proves startup failed but does not identify the underlying database/Redis/native-library failure. Missing OpenSSL was a separate build warning; a fixed 4000 container probe was a separate configuration defect. Neither should be claimed as the proven cause of that startup exception.

Startup now emits one structured `startup_failed` diagnostic with a phase, a fixed error code/message, optional approved upstream error code and invalid variable **names**. It never serializes raw error messages, stacks, database URLs, environment values or nested causes. Initialization failures still terminate the process; database permissions, TLS and forced RLS remain mandatory.

| Code                                                     | Next check                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| CONFIGURATION_INVALID                                    | Correct the listed variable names using the table above                                                                   |
| DATABASE_ROLE_UNSAFE                                     | Use the existing restricted application connection, not an owner/admin connection                                         |
| DATABASE_AUTH_FAILED                                     | Verify the staging runtime role's current password privately in Render                                                    |
| DATABASE_PERMISSION_DENIED                               | Review the existing runtime grants and selected database; do not broaden the role to owner/BYPASSRLS                      |
| DATABASE_RLS_REQUIRED / DATABASE_SCHEMA_MISSING          | Review branch and migration history with the operator connection before applying anything; do not run reset/db push/seeds |
| DEPENDENCY_DNS_FAILED / DATABASE_UNREACHABLE             | Check endpoint spelling, project availability and Render outbound connectivity                                            |
| DEPENDENCY_TLS_FAILED                                    | Check verified TLS, original cloud hostname and trusted CAs; do not disable verification                                  |
| DATABASE_TIMEOUT / DEPENDENCY_CONNECTION_TIMEOUT         | Check cold-start/network availability and bounded connection timeout                                                      |
| REDIS_CONNECTION_FAILED                                  | Correct Redis configuration or leave it empty if Redis is unused                                                          |
| HTTP_PORT_IN_USE / HTTP_BIND_DENIED / HTTP_LISTEN_FAILED | Check HOST, Render's PORT and Docker Command                                                                              |
| NATIVE_DEPENDENCY_FAILED                                 | Check the container architecture and system libraries                                                                     |

The full cause of a previous Render failure remains unconfirmed until the configured Render role is checked or a new diagnostic from this revision is available. A successful local build is not a successful Render deployment. Keep secret values out of shared logs.

## Verification — 7 December 2026

- `npm run check` passed typecheck, lint, formatting, 64 tests across seven suites and the production Node build. Integration tests used isolated local `xelen_test`, never Neon.
- Actual compiled-process smoke checks returned `CONFIGURATION_INVALID` for an invalid URL without leaking it, `DATABASE_ROLE_UNSAFE` for the local test owner connection and `DATABASE_UNREACHABLE` for a refused test connection. A restricted test runtime reached readiness on a supplied non-default port; the same container health-probe script exited 0 against it. All failing startup processes exited 1.
- Prisma's installed pg adapter discards some original socket/TLS codes and retains an error kind instead. Diagnostic coverage includes its actual nested `DriverAdapterError.cause.kind` shape while excluding its host, reason and other raw metadata.
- A separate read-only check of the verified Neon staging profile confirmed the expected `xelen_app` identity, no elevated reachable roles, zero owned application tables and all four forced-RLS tenant tables. It does not inspect or prove Render's separately configured environment. No cloud migration, seed, role change or production operation was performed.
- Production dependency audit: zero vulnerabilities. The latest full audit reports 11 low-severity affected packages in the existing development minimatch dependency chain (GHSA-3924-r96c-gp9w); the moderate-severity audit command passes. The minimatch advisory was also present in the supplied build log and did not cause its startup exception. No dependency update was introduced for this deployment fix, and no forced package downgrade was applied.
- Docker/its daemon are unavailable on the local machine, so an actual Linux image rebuild and Render redeploy remain unverified. Docker package changes follow the Prisma v7 Debian-image guidance. The fixes remain local until explicitly committed/pushed and deployed; no Render service settings or secret values were changed by these tools.
