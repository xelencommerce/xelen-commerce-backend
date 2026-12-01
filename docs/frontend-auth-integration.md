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

Only authentication and reusable transport are integrated. Public signup cannot assign platform roles. Email verification precedes required MFA; no password-only session is accepted. Refresh tokens are HttpOnly, access tokens are memory-only, and the sole browser-persisted auth coordination value is a non-sensitive logout-pending marker. Backend roles, permissions, memberships, RLS and session revocation remain authoritative.

Business onboarding, uploads and dashboard data remain unintegrated. Existing workspace pages are guarded placeholders; approved design previews remain development-only. MFA settings/removal/regeneration are deferred until settings screens are approved.
