# Independent Super Admin setup and scheduled staging handover

## Status and approval gates

Source implementation is prepared locally. Do not apply the new migration, send messages, transfer/reset accounts, push or deploy without the owner's explicit approval for that step. No administrator settings UI or public administrator registration is added.

The reviewed account mapping is intentional:

- Tapha keeps the existing user UUID, current password, platform role, permissions, history and associated records. Its email becomes `taphafaye152@gmail.com`; its shared authenticator, recovery codes, sessions and outstanding grants are invalidated during the approved cutover.
- Asad receives a new UUID at `zellencommerce@gmail.com`, with the existing SUPER_ADMIN role and no merchant/membership. He creates a new password and his own authenticator. The original password stays with Tapha's transferred UUID.

No JWT, token-hashing or MFA encryption key changes are required. The setup invitation contains an account-bound capability; never copy it to chat, screenshots, shell arguments or logs.

## Additive migration

`prisma/migrations/202612100002_admin_setup/migration.sql` adds only:

```sql
ALTER TYPE "TokenPurpose" ADD VALUE 'ADMIN_INVITATION';
ALTER TYPE "TokenPurpose" ADD VALUE 'ADMIN_MFA_RESET';
ALTER TYPE "ChallengePurpose" ADD VALUE 'ADMIN_SETUP';
```

It changes no account data, tables, keys, permissions or RLS policies. Existing migration files are unchanged. PostgreSQL requires committing enum additions before using their values; application/operator writes occur after migration completion.

The owner approved this migration for isolated local `xelen_test`, and it has been applied there successfully. `npm run db:migrate:test` validates the exact local test target; this approval does not extend to Neon staging or production. Never redirect this command or the automated suites to Neon.

Before a shared staging migration, compare migration history and use a reviewed migration-only bundle/configuration. **Do not run the unfiltered staging migrate command:** the unrelated `202612030001_dashboard_design_demo` migration is still intentionally unapplied on Neon. Do not delete/rewrite it or falsely mark it applied. Preserve checksums and the already-applied historical review migration. Production is out of scope.

## API contracts

Both endpoints are public capability endpoints with no-store responses, normal global JSON validation, exact Origin/CSRF policy and separate rate limits. They cannot assign a role or issue an authenticated session.

- `POST /api/v1/auth/admin-setup/context`, body `{token}`: returns `{maskedEmail,passwordAction:'CREATE'|'CONFIRM',expiresIn}`. Reads the account-bound invitation without consuming it. Context is limited to 30 requests/IP/minute.
- `POST /api/v1/auth/admin-setup/accept`, body `{token,password,confirmPassword?}`: validates the server-selected password mode and consumes the invitation under the existing per-user lock. Returns the existing `MFA_ENROLLMENT_REQUIRED` response, TOTP only, expires in 600 seconds. Invitation acceptance is limited to 15/IP/15 minutes and 5/token/15 minutes. Invalid passwords do not consume a valid grant.
- Reuse `/auth/mfa/totp/setup` and `/auth/mfa/totp/confirm`. A successful six-digit confirmation produces the session and ten fresh recovery codes. No session exists before TOTP confirmation.

Invalid, expired, consumed, role-revoked, suspended, already-enrolled or unrelated-account grants produce generic `INVALID_ADMIN_SETUP`. Password-policy failures produce `VALIDATION_ERROR`. Normal password login for an administrator missing enrollment produces `ADMIN_SETUP_REQUIRED` after valid email/password checks. Legacy unbound REGISTRATION/ENROLLMENT challenges cannot enroll Super Admins, including challenges minted before deployment. Authenticated MFA enrollment still requires a current session and password-plus-MFA reauthentication.

Tokens use independent HMAC domains (`admin-invitation`, `admin-mfa-reset`), 256 bits of randomness and 24-hour expiry. Password confirmation, email verification and challenge issuance are atomic. Accepting the email capability explicitly establishes ownership of the target email; merely opening the link does not.

## Browser setup

`/super-admin/setup#token=…` uses the existing authentication shell, fields, password requirements, loading overlay and marketing animation. The token is captured in memory and scrubbed from the URL. It never enters query keys, localStorage or sessionStorage. The non-consuming context query is cancellable and non-retrying; acceptance is an explicit non-retrying mutation.

An already signed-in browser must explicitly sign out before accepting another account's invitation. Tapha confirms his current password. Asad creates and confirms a policy-compliant password. Continue consumes the link and starts the real account-specific QR; the existing screen offers QR retry if generation fails. OTP confirmation, one-time recovery-code acknowledgment and verified `/auth/me` lead to `/admin`.

Refreshing a scrubbed invitation requires reopening its email. Refreshing/losing a consumed setup challenge requires authorized operator resend; ordinary login/password reset does not grant initial admin enrollment. A lost response cannot silently mint a second challenge. Later logins use the common email/password page and the account's enrolled authenticator code.

## Operator commands

All commands select the existing pinned Neon **staging** profile, verify the direct operator endpoint and TLS, and refuse the runtime/inspector role. `.env.neon.staging` remains ignored. No command accepts a token or password in argv or prints credentials. No production command is provided.

Set `ADMIN_EXPECTED_USER_ID` to the reviewed source UUID from the local dry-run report. It is a non-secret guard, not an authorization token. Operator-only `ADMIN_EMAIL` and optional `ADMIN_SETUP_ORIGIN` are inputs, not new deployment secrets. The default setup origin is the approved public Vercel frontend; HTTP/localhost/paths/credentials in origins are rejected.

```sh
npm run admin:handover:staging
npm run admin:setup:resend:staging
npm run admin:create
npm run admin:delivery-check:staging
```

These default to read-only dry runs. Provision/resend also require the reviewed `ADMIN_EMAIL`; resend requires the target `ADMIN_EXPECTED_USER_ID`. Existing emails are never silently promoted. The legacy password-reset-based provisioning command has been replaced by invitation-based provisioning.

Only after step-specific approval and actual receipt confirmation:

```sh
npm run admin:delivery-check:staging -- --apply --workers-upgraded
npm run admin:handover:staging -- --apply --workers-upgraded --delivery-confirmed --confirm-handover
npm run admin:setup:resend:staging -- --apply --workers-upgraded --delivery-confirmed
```

The delivery check has no token/link and changes no account. Provider acceptance is not proof of inbox receipt: both recipients must confirm receipt privately before the scheduled interruption. A failed check must not proceed to handover.

`--workers-upgraded` and `--delivery-confirmed` are explicit operator attestations, not automatic proofs. Upgrade/stop **all** local and Render workers sharing staging first; old workers do not understand new outbox message types. Verify matching existing encryption/hash keys without revealing them. New messages snapshot the reviewed public HTTPS origin inside the encrypted payload, so any compatible worker uses the public origin rather than its own localhost URL. Existing verification/recovery message formats remain supported.

## Cutover transaction and retries

The operator transaction sets `row_security=off` to fail closed if its connection would see policy-filtered rows; this setting does not bypass policies or broaden runtime privileges. The handover verifies the exact active, verified source UUID/email, the existing PLATFORM SUPER_ADMIN/dashboard permission, exactly one TOTP enrollment, no active merchant membership and unused destination email. Per-user and handover locks serialize with authentication. It retains the original password hash/history, revokes sessions and refresh access, invalidates grants/challenges/outbox and recovery codes, removes the old factor, and sets the transferred user pending/unverified.

The freed email receives a new pending administrator with an unknowable random initial password. Both hashed grants, encrypted email jobs, role assignment and correlated null-actor operator audit events commit in the same transaction. Any email collision, database or outbox error rolls back everything. Completed handover reruns return `ALREADY_HANDED_OVER` and cannot reset either account. No merchant record/membership is created.

Resend is a separate explicit action for a reviewed PENDING administrator with no enrolled factor and an existing dedicated admin grant. It invalidates old pending grants/challenges and enqueues one new 24-hour invitation. It cannot reset a completed/active account. Delivery failure leaves a pending account; never restore the old shared authenticator or enable password-only access.

Schedule the short access interruption with both administrators. Asad should complete setup first, then Tapha. Each enters their own password, scans their own QR, confirms their own code and saves their own recovery codes privately. All subsequent access requires mandatory TOTP.

## Verification

Automated integration/browser fixtures are confined to local `xelen_test`; provider delivery is mocked. Browser fixture invitation endpoints exist only in `test/browser-server.ts`, bind loopback and are excluded from application builds. Sensitive traces/videos/screenshots stay disabled. The application proxy adds only the two exact setup POST paths.

Tests cover invitation acceptance, role checks, password modes, invalid/expired/reused/purpose-confused/concurrent grants, old challenge rejection, TOTP independence, fresh recovery codes with historical rows, revoked sessions/tokens, atomic rollback, email conflicts, read-only dry run, reruns and controlled resend. Existing merchant/RLS/session tests remain required. Real inbox receipt and personal enrollment require the approved two-person staging walkthrough; fixture success must not be reported as actual delivery.

## References

- [OWASP MFA reset and factor replacement guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html)
- [PostgreSQL ALTER TYPE and enum transaction behavior](https://www.postgresql.org/docs/current/sql-altertype.html)
