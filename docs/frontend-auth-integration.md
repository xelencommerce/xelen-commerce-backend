# Authentication integration operations

## Environment

Browser: `VITE_API_BASE_URL=/api/v1`. Local Vite proxy only: `API_PROXY_TARGET=http://127.0.0.1:4001`.

Backend staging: existing restricted runtime `DATABASE_URL`, TLS/pool settings, `DATABASE_ENVIRONMENT=staging`, existing JWT/hash/encryption keys, `FRONTEND_URL=http://localhost:5173`, exact `CORS_ORIGINS`, `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`. Keep `SMS_PROVIDER=disabled`. Local development uses existing development cookie settings; deployed Render requires production runtime mode and HTTPS.

Vercel server function: `BACKEND_API_ORIGIN` is a fixed HTTPS Render origin, and `AUTH_PROXY_SECRET` is a private random value of at least 64 characters matching the backend. No `VITE_` prefix on either. The proxy validates path/method/origin, bounds JSON bodies, strips unrelated cookies, preserves separate Set-Cookie/CSRF/Retry-After, blocks upstream redirects, and returns no-store responses. Only platform-supplied Vercel client IP is forwarded with the private proxy credential; the backend ignores unauthenticated IP headers. API requests do not fall through to SPA HTML.

Use identical staging encryption/hash configuration on local and Render instances sharing the staging database. Do not replace keys to make configuration pass: existing TOTP secrets/outbox payloads depend on them. Keep production Neon and production keys separate. Do not place operator URLs in runtime deployment configuration. No hosting is provisioned by this integration.

## Local commands

From backend: `npm run dev:staging`. From frontend: `npm run dev`. Swagger remains available in development at the existing `/api/docs` and `/api/docs-json`; do not enable it publicly in production.

Run `npm run check` and `npm audit --audit-level=moderate` in the backend. Run `npm run check` in the frontend. Run frontend `npm run test:e2e` only when the isolated local xelen_test database is configured and no other integration suite is using it. The fixture API on port 4010 is local test code, not part of the deployed app. Tests never use shared Neon or send real emails.

## Real delivery verification

The owner approved the staging sender/test recipient `zellencommerce@gmail.com`, display name Xelen Commerce. The rotated key is backend-only. A restricted key can send while refusing sender/account listing: observed `403 permission_denied`, resource account. Do not broaden key permissions merely to inspect senders. Provider acceptance is recorded independently of human inbox receipt. Free-address senders may be rewritten by Brevo; a branded production sender requires separate domain verification.

A controlled staging registration was submitted through the browser. Brevo accepted the verification email and the owner confirmed inbox receipt. Human verification/MFA completion, password-reset receipt and deployed Render/Vercel cookie behavior must be reported separately from isolated automated tests. No email token is read from the database to complete the live flow.

## Scope and security

Authentication, authorized dashboard reads and merchant business-profile GET/PATCH are integrated. Public signup cannot assign platform roles. Email verification precedes required MFA; no password-only session is accepted. Refresh tokens are HttpOnly, access tokens are memory-only, and browser-persisted auth coordination values are a non-sensitive logout-pending marker and a per-tab non-secret signup-flow UUID. Backend roles, permissions, memberships, RLS and session revocation remain authoritative.

The protected `/admin` route and `/admin/master-dashboard` alias use the existing V1 design with real supported counts and audit activity. `/merchant` displays verified identity, authorized memberships and an editable business profile. Business onboarding previews and uploads remain isolated from normal registration. The old dashboard preview route is removed in every build. Bento/reference fixtures are only imported by component tests. MFA settings/removal/regeneration are deferred until settings screens are approved.

## Signup continuation and browser origins

New signup email links confirm verification on the link device. The original Check your email page polls cookie-authorized status and atomically claims the existing MFA challenge; the link page says to return to the original browser. A per-tab sessionStorage UUID plus a one-hour HttpOnly cookie preserve the waiting page after reload. Refreshing an unfinished MFA still requires login. Already-open legacy signup pages cannot receive new continuation proof retroactively.

Use Vite development at localhost:5173 and production preview at localhost:4173; never replace development with preview on the same port. Old tabs can otherwise request dev /src asset URLs from the production SPA and receive HTML. The original email SVG remains bundled locally. Set FRONTEND_URL to the actual frontend origin and allow exact origins in backend CORS. Real phone testing requires reachable HTTPS staging frontend/backend URLs: localhost on a phone addresses that phone. Vercel/Render deployment and physical-device testing remain separate from local browser-context tests.

Apply the additive registration migration first, restart the backend, then serve the compatible frontend. The same-origin proxy accepts the existing auth routes, exact dashboard GET endpoints and UUID-scoped business-profile GET/PATCH only. Dashboard query parameters are allowlisted; the internal rewrite path is never forwarded as a query argument. Cookie, Origin, CSRF, timeout, header and no-store protections remain intact.

## Continuation verification — 1 December 2026

- Backend `npm run check`: typecheck, lint, formatting, 47 unit/integration tests and build passed. Integration tests used local xelen_test with manually driven fake delivery; its real-provider worker timer is explicitly disabled. `npm audit --audit-level=moderate`: zero vulnerabilities.
- Frontend `npm run check`: typecheck, lint, formatting, 126 tests and production build passed. Vite reports a non-failing main-chunk size advisory. No animation implementation was changed.
- Playwright: eight desktop/mobile browser tests passed on the isolated local fixture API/database. Coverage includes same-browser and separate-mobile-context verification, refresh before/after verification, offline recovery, single claim, no session before MFA, complete TOTP/recovery/session/logout/reset contracts, typography and responsive layouts. These are fixture deliveries, not physical-phone or real-provider delivery tests.
- Screenshots are local-only under frontend/test-results, including signup-waiting, signup-verified and signup-continued states. The original SVG loads in the production build and in Vite development (200 image/svg+xml, positive image dimensions, no page errors in the development smoke check).
- Additive migration applied to local xelen_dev, isolated xelen_test and Neon staging; staging migration status is current. No production database migration, seed, account alteration or deployment was performed.
- Staging runtime remains xelen_app, non-superuser and NOBYPASSRLS, does not own RegistrationFlow, retains all four forced tenant RLS policies, and has validated same-user flow/token constraints. Migration history remains operator-only; its status was checked through the authorized migration profile.
- Restarted staging backend: live/ready endpoints return 200, database ready; a status request without signup proof returns 401 INVALID_REGISTRATION_FLOW. Updated OpenAPI includes both continuation endpoints and a separate signup-cookie security scheme.
- Local development is running at http://localhost:5173 against backend port 4001. No secrets, commits or pushes were made. README files remain Git-ignored. Physical phone verification, public HTTPS origins and deployed proxy/cookie verification remain pending hosting configuration.
