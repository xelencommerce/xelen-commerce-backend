# Authentication and browser integration

## Approved flow

Public registration creates a pending user, pending merchant and Merchant Admin membership in one transaction. It cannot assign a platform role. Email ownership **must be verified before MFA enrollment or a session**; this additional step was explicitly approved. Registration, email resend and forgot-password use the same generic eligibility message for existing/unknown accounts.

1. POST `auth/register` with normalized email, password and matching confirmation. Receive 202 REQUEST_ACCEPTED with a non-secret registrationFlowId and expiresIn; email delivery is queued transactionally and a restricted HttpOnly signup cookie is issued.
2. Read the email's opaque token. The frontend implements `/verify-email#token=...` (and accepts legacy query-token links), captures the token in memory, removes it from the URL, and explicitly POSTs it to `auth/verify-email`.
3. New links return EMAIL_VERIFIED only. The initiating browser polls GET auth/registration/:flowId/status using its signup cookie, then POSTs auth/registration/:flowId/claim with CSRF and Origin. One atomic claim returns MFA_ENROLLMENT_REQUIRED, challengeToken, methods and expiry; keep the challenge only in memory. Older unbound email tokens retain their previous verification-tab MFA response.
4. TOTP: POST `mfa/totp/setup`, show the real QR/URI, then POST `mfa/totp/confirm` with the challenge and current six-digit code. SMS: POST `mfa/challenge` with method SMS and normalized E.164 phone, then `mfa/verify` with the delivered code. Public methods still require possession of a valid scoped challenge.
5. Only confirmed MFA issues AUTHENTICATED, a short-lived bearer access token, and an HttpOnly refresh cookie. Save one-time recovery codes securely offline. GET `auth/me` for verified roles, memberships and navigation destination.

Normal login: password -> MFA_REQUIRED -> select factor -> verify -> session -> `me`. A verified user with no enrolled methods receives initial enrollment instead of a session. Merchant users can use TOTP, SMS or one-time recovery codes. SUPER_ADMIN accounts require TOTP for platform endpoints. A recovery-code session can perform recovery/re-enrollment but cannot access the platform dashboard until TOTP sign-in. Account/merchant status is not KYC approval.

## Passwords and abuse controls

Email is trimmed/lowercased, max 254 characters. Passwords are 8–128 characters with uppercase, number and non-whitespace special character; backend policy matches the current frontend. Confirmation is mandatory on register/reset. Argon2id uses 64 MiB memory, time cost 3, parallelism 1. Passwords, codes and bearer tokens never enter logs. Unknown-user login performs a dummy Argon2 verification and returns the same generic invalid-credentials response. Verify performance under production load and review breached-password screening as a later approved requirement.

Global request limit is 600/min/IP; login additionally 30/min/IP and 10/15 min/email. Five invalid password attempts lock an account for 15 minutes. Registration 5/hour/IP; reset and verification resend 3/hour/email; sensitive reauthentication 5/15 min/user. Buckets are atomic across replicas. Use a trusted ingress/WAF for traffic floods, payloads before the app and distributed bot abuse. Lockout plus cooldown intentionally limits abuse but may deny legitimate access during an attack; tune against operational evidence.

## Tokens, cookies and CSRF

Access: HS512, distinct signing secret, fixed issuer/audience/type/purpose, default 900 seconds. Browser keeps it in memory only. Every protected request checks the current DB session, user and current database roles/permissions, so revocation takes effect immediately. JWT signatures never establish frontend-chosen roles or tenancy.

Refresh: separate HS512 secret/audience/type/purpose. Only an HMAC of each token persists. Each rotation locks the session, consumes the old token and creates its replacement. Reuse revokes the session, including the newly rotated token. Session absolute expiry is 7 days, or 30 days for remember=true. Refresh does not extend the absolute lifetime. The client must serialize refresh across concurrent requests/tabs; stale parallel refreshes intentionally trigger reuse detection.

Production/staging cookie names are `__Host-xelen_refresh` and `__Host-xelen_csrf`; host-only Path=/, Secure, SameSite=Lax by default, and HttpOnly on refresh. CSRF is a signed random value, also returned in the authentication/refresh JSON for separate frontend origins. A refresh cookie is never serialized into JSON. With a refresh or signup-continuation cookie present, **every unsafe request** needs an exact allowlisted Origin and matching signed CSRF cookie / `X-CSRF-Token`. Cross-site deployment may use SameSite=None only over secure staging/production; browser third-party cookie restrictions may require a same-site API domain/BFF.

Axios/fetch configuration: `withCredentials:true` / `credentials:'include'`; Bearer header for protected APIs; CSRF header for mutations. On reload, GET `/auth/csrf` with credentials, then POST `/auth/refresh` with returned token/header and credentials, then GET `/auth/me`. Read a newly rotated csrfToken from each session response. Do not read an HttpOnly cookie or store long-lived credentials in localStorage. Logout needs a valid access token; restore first if necessary. Clear in-memory auth/query caches after logout, and cancel/remove tenant queries before switching authorized tenants.

## MFA controls and sensitive actions

Challenges expire absolutely after 10 minutes. SMS codes expire after 5 minutes or earlier challenge expiry, are stored only as domain-separated HMACs, permit five cumulative failed attempts and at most five sends per challenge, with 45 seconds between sends. Resend does not reset attempts or extend the absolute deadline. Every successful challenge is consumed. TOTP uses SHA1, 6 digits, 30 seconds and a ±1-step clock window; a per-method monotonic accepted counter prevents replay across separate challenges. Keep servers time-synchronized.

TOTP secrets/pending secrets are AES-256-GCM encrypted with unique IVs. Ten random 96-bit recovery codes are disclosed once and stored only as HMACs; use is atomic and single-use. A confirmed method is required before session issuance; QR output is real enrollment material, not a fixture.

MFA modification: authenticated POST `reauthenticate` (current password) -> scoped STEP_UP challenge -> verify existing factor -> five-minute single-use session-bound reauthToken. Consume it at `mfa/enrollment`, `mfa/recovery-codes` or `mfa/remove`. Enrollment must be separately confirmed. Removal cannot remove the last factor or platform TOTP; it revokes all sessions. Replace platform TOTP through reauthenticated enrollment. Administrative recovery when all factors/codes are lost requires a reviewed operator policy; no bypass endpoint is provided.

## Recovery and privileged provisioning

Forgot-password returns generic 202. The random 256-bit link token expires after 15 minutes, is HMAC-stored, and is consumed once. Reset invalidates every session, outstanding challenge and user grant. Verification links expire after one hour. Email outbox payloads are encrypted, bounded by token lifetime, retried and deleted after completion/exhaustion. No debug token endpoint or log delivery exists.

`ADMIN_EMAIL=authorized@example.com npm run admin:create` now performs a read-only, pinned staging provisioning check by default. Applying the approved command requires explicit worker/delivery attestations and creates an unverified pending account with the existing SUPER_ADMIN role, an unknowable initial password and a dedicated 24-hour invitation through the encrypted outbox. Explicit acceptance establishes email ownership and creates the password; TOTP confirmation precedes any session. Existing emails are never promoted. See the handover runbook for apply/resend approval gates. Do not run the migration/operator identity in the web service. No privileged account is seeded automatically.

For a separately authorized conversion of an existing **staging** merchant account, use `admin:convert:staging` with `ADMIN_EMAIL` and its reviewed `ADMIN_EXPECTED_USER_ID`. This command validates the pinned staging branch and direct operator TLS connection, then requires an exact active, email-verified account with a confirmed TOTP method. In one transaction it revokes active merchant memberships, grants the configured PLATFORM-scoped SUPER_ADMIN role, revokes sessions and outstanding grants/challenges/signup continuations, and appends correlated operator audit events. Existing businesses/profiles, password hashes, email verification, enrolled factors and recovery codes remain intact. Revoked memberships retain their history. Reruns on an already converted account are no-ops. This is not a production conversion tool, an HTTP endpoint or a public registration option. The user must log in again with their own existing password and authenticator; recovery-only sessions cannot read platform APIs. No password or MFA material is requested through chat or printed by this command.

Rotate signing/HMAC/encryption keys through a planned operation: key changes invalidate tokens, and changing the MFA encryption key without decrypt/re-encrypt migration makes existing factors/outbox unreadable. Current v1 ciphertext has no key ring. A versioned key-rotation rollout and external secret manager remain production requirements.

## React integration additions

`auth/me` additionally reports `emailVerified: true` and `mfaMethod: TOTP | SMS | RECOVERY`. These values follow current database-verified session state. Frontend `/admin/master-dashboard` maps to its existing protected `/admin` placeholder; the Super Admin TOTP restriction is retained. No dashboard data is integrated.

MFA responses identify unavailable SMS methods when the provider is disabled. TOTP setup reuses an authorized pending secret and reports remaining challenge lifetime. SMS remains provider-gated and no fake delivery is enabled. Initial recovery codes are displayed once in browser memory and cleared after acknowledgment; settings/regeneration remain separate.

Registration, verification resend, and reset request responses include `resendAfter: 45`. Cooldown enforcement and hourly limits run before account eligibility checks; generic accepted responses retain enumeration protection. `error.fields` contains allowlisted field names and generic safe messages, never input values. Rate-limit errors expose `error.retryAfter` and `Retry-After`. Password reset clears the requesting browser's cookies and retains global session/challenge invalidation.

Brevo uses the native transactional HTTPS API behind DeliveryService, with backend-only key/sender validation. The encrypted outbox remains transactional. A 202 response means accepted/queued, not delivered. Audits distinguish EMAIL_PROVIDER_ACCEPTED, EMAIL_DELIVERY_SKIPPED, and EMAIL_DELIVERY_EXHAUSTED. Permanent provider rejections stop retries; retryable failures use bounded backoff and provider timing. No recipient/token/payload/provider diagnostic enters logs. New message links carry tokens in fragments and describe expiry. SMTP remains supported.

Same-origin browser requests use `/api/v1` through Vite locally and the Vercel server function after deployment. Current browser CSRF cookies must be read per unsafe request because another tab can rotate them. Web Locks serialize refresh/cookie operations across tabs; generation checks and cache cleanup prevent late session resurrection. Never weaken refresh reuse detection to accommodate concurrency.

## Original-browser signup continuation

The additive migration `202612010001_registration_continuation` adds RegistrationFlow and a nullable, same-user composite foreign key on email-verification UserToken records. Apply it with the existing migration profile before restarting compatible backend/frontend code. No tenant policies, existing user records, or legacy tokens are rewritten.

RegistrationFlow stores the HMAC of a 256-bit random cookie, never its plaintext value. The cookie is HttpOnly, host-only, Path=/, SameSite=Lax and Secure in staging/production runtime modes (`__Host-xelen_registration`; development uses `xelen_registration`). It expires after one hour. The initiating tab stores only the UUID selector in sessionStorage; it confers no rights without the cookie. No endpoint checks account verification by email alone.

Duplicate requests receive the same response shape and cookie but an inert flow with no user link. Resends with valid cookie/selector renew pending real or inert flows identically; inert flows never deliver email or acquire an account. A newer signup cookie cancels its predecessor. Newly issued verification tokens belong to exactly one flow and user; authorized resends consume previous links. Status discloses PENDING/VERIFIED/CLAIMED/EXPIRED and the originally entered address only with matching cookie proof. Expired states omit the address.

Claims lock the user and atomically consume the flow before issuing an existing registration MFA challenge. They never issue access/refresh tokens. Concurrent or repeated claims cannot mint a replacement challenge. Lost responses require signing in again. The successful response clears the signup cookie; finishing MFA, password reset and logout invalidate relevant continuations. Expired flows and their bound tokens are removed by auth:cleanup. A deleted flow cannot turn a bound token into a legacy token.

Frontend polling runs every three seconds only while visible/online, resumes on focus/reconnection, and consumes AbortSignal on unmount. Non-secret BroadcastChannel notifications wake other tabs; the backend still verifies proof. MFA challenges remain memory-only. Existing waiting tabs created before this protocol cannot obtain continuation rights retroactively: finish the legacy email-tab flow or sign in after verification.

## Independent administrator setup

See [the administrator handover runbook](admin-handover.md) for the account-bound setup endpoints, additive enum migration, read-only operator commands, deployment compatibility and explicit cutover approvals. Public registration cannot create administrators. Initial Super Admin enrollment requires an authorized ADMIN_SETUP challenge; a password-only login cannot mint one.
