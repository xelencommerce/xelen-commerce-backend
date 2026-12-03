# Loading and workspace integration

Current dashboard presentation: the approved follow-up uses fixed frontend Figma figures and a compact V1/Bento layout switch. The previous live-dashboard presentation below is historical. Authentication and Merchant profile integration remain real. The source selector/banner and unfinished database demo endpoints/seed integration have been removed. No new migration or seed is applied to Neon for this revision.

The existing frontend now renders a protected V1 Super Admin dashboard and a Merchant account/business-profile home. All authorization, MFA, membership and RLS checks remain server-enforced. No production database changes or schema migration are required for this milestone.

## Requests and ownership

- `/admin` and its protected `/admin/master-dashboard` alias require a verified Super Admin identity and TOTP session. The initial dashboard makes one overview request and one paginated activity request. Other navigation destinations explicitly report that they are not connected.
- `GET /super-admin/dashboard/overview` additively includes the existing metrics, GMV, payment-health, risk-alert and settlement contracts in one audited transaction. Real merchant counts and activity are available. Financial, support, settlement, risk and KYC sources remain unavailable/null.
- `/merchant` shows `/auth/me` identity and memberships. A sole membership is selected automatically; multiple memberships require an explicit selection. Identity/tenant query keys, request cancellation and protected-cache cleanup prevent old tenant data remaining visible.
- GET/PATCH `/merchants/:merchantId/business-profile` remains subject to active membership, permissions and tenant transactions. The frontend uses the existing industry/name validation, handles a missing profile, and invalidates the profile and current-user queries after saving.
- `/auth/me` membership names/statuses are read through verified tenant contexts. Its existing role, permission and membership fields are preserved.

## Foreground loading

The frontend activity provider counts overlapping foreground operations. It preserves the current page beneath a translucent blurred backdrop, displays a branded spinner and announcement, makes background content inert, contains keyboard focus and restores focus when finished. Buttons also show their own spinner. Reduced motion disables rotation. Settled operations and unmount release their activity handles; validation and synchronous controls do not start loading.

Login and signup render before restoration completes. Credential submission awaits the existing restoration promise, rejects uncertain session state, and redirects an already authenticated identity without submitting another account's credentials. Protected routes retain a neutral skeleton and overlay until identity/roles/MFA are verified. Polling, date filters, pagination and routine refetches use non-blocking section feedback. Route code preloads alongside MFA; no protected data is prefetched. No artificial minimum loading duration or auth animation changes were added.

## Staging fixture command

```sh
cd /Users/asad/Documents/xelen/backend
npm run db:seed:staging
```

This is separate from `db:seed`. The ignored staging profile and tracked target registry must identify project `tiny-unit-42456338`, staging branch `br-damp-feather-bbmimeif`. The command requires the direct privileged migration URL for that same database with verified TLS; the API continues using restricted `xelen_app`. Never place the migration URL in the frontend or runtime host.

The command inserts 12 deterministic, labelled demo merchants/profiles, using supported statuses and industries and the actual current UTC day. Each matching `DEMO_SEEDED` event is a fixture event, not a historical customer action. `isDemo` marks these API rows. Existing fixture timestamps are preserved on repeat execution. Collisions fail closed and existing accounts/memberships are never attached or changed. If an earlier fixture is corrupted, stop and review it rather than overwriting it. Production excludes demo activity; staging/development displays a notice. No financial values, accounts, privileged roles or verification approvals are seeded.

## Verification procedure

Run backend `npm run check` to completion before frontend `npm run test:e2e`: both integration suites use isolated local `xelen_test` and must never run concurrently. Run frontend `npm run check`, and `npm audit --audit-level=moderate` in each repository. The local browser fixture server seeds only the guarded test database and exposes test-only role provisioning for newly registered fixture addresses; no such route is present in a production build. Real email and physical-device delivery are separate from fixture-based browser verification.

The previous dashboard preview URL is removed in development and production. Bento/reference component fixtures remain isolated for later design review. No migration, paid provisioning, deployment or Git push is included. Full-resolution Figma sidebar/Bento verification remains a separate design requirement.

## Verified results — 3 December 2026

- Backend: `npm run check` passed typecheck, lint, formatting, 49 tests across five suites and the production build. Swagger exports include the aggregate overview, membership names/statuses and business-profile response schemas.
- Frontend: `npm run check` passed typecheck, lint, formatting, 134 tests across 20 files and the production build. A subsequent build/format check passed after correcting CSS declaration order so production minification preserves the standard backdrop-filter property.
- Playwright: all 14 desktop/mobile authentication and workspace tests passed against isolated local xelen_test. After the final visual and duplicate-submit fixes, all six workspace cases passed again, including 320px, tablet and short desktop resizing, computed production blur, focus containment, reduced motion, profile persistence/reload, role denial, date filters, sorting, pagination and two initial dashboard data requests. Existing authentication, original-tab continuation and tenant-isolation coverage remains passing. No real-provider or physical-phone delivery claim is made by these tests.
- Both dependency audits report zero vulnerabilities. Existing non-failing toolchain deprecation warnings and the frontend's approximately 567 kB main-chunk advisory remain; no new dependency was added.
- The authorized staging command inserted 12 merchants/profiles/events; its second run reported inserted=0, existing=12. Read-only verification found exactly 12 labelled merchants, 12 profiles, 12 actor-less DEMO_SEEDED events and zero associated memberships. Verified TLS, non-superuser/NOBYPASSRLS runtime role, non-runtime ownership and all four forced tenant RLS tables remain intact. Production was untouched.
- The restarted staging API returned 200 for live/ready, database ready. Unauthenticated dashboard/profile requests returned 401 AUTHENTICATION_REQUIRED. No staging accounts were created or promoted for workspace testing.
- Local public-form timing was approximately 777 ms on a fresh browser context and 372 ms on a repeat visit, compared with the earlier 5751/1026 ms baseline. These are local Vite measurements without latency throttling, not a deployment SLA or database wake-up measurement. Forms were editable before restoration completed. Dashboard initial data-request count is two, verified in browser tests.
- Desktop/mobile screenshots were visually inspected under the adjacent frontend's local `test-results/`: loading-overlay, merchant-workspace, admin-expanded and admin-workspace. Auth composition/marketing animation is preserved. Missing-source states intentionally differ from the original illustrative financial cards; full Figma pixel verification is not claimed.

Local frontend remains at http://localhost:5173 with the Neon staging API on port 4001. Sign in with an authorized account and complete MFA to reach its workspace. Production hosting/proxy/cookie verification, original unavailable business sources and remaining full-resolution Figma review are outside this milestone. README files remain ignored and local; no commit, push or deployment was performed.

## Fixed Figma presentation follow-up

The frontend now uses Admin-owned static fixtures behind a replaceable data-source boundary. It makes zero dashboard HTTP requests and no database writes. A small Sample data tag replaces the staging banner; the compact List/Grid control switches V1 and Bento via URL state while preserving independent sidebar and date selections. Dates change selection only, and values remain fixed until real dashboard integration is approved. Existing live REST contracts remain available but unconsumed by this page.

The abandoned design-demo HTTP modules and staging seed extension were removed. Migration 202612030001_dashboard_design_demo and its inert Prisma model are retained because the migration was already applied to isolated xelen_test. Its history/checksum must not be rewritten. This revision does not roll it out to Neon or seed new financial/design records; any later database retirement requires a reviewed follow-up. Existing staging fixtures, memberships and the authorized Super Admin account are unchanged.

A local timestamp regression was traced to the installed Prisma pg adapter interpreting non-UTC sessions incorrectly. Runtime connections now set TimeZone=UTC in startup options, retaining TLS and tenant-local RLS settings. Tests assert both the connection timezone and an absolute UTC boundary binding. No stored dates are rewritten. This configuration is consistent with the [Prisma adapter issue](https://github.com/prisma/orm/issues/28629) and [Neon's supported timezone startup parameter](https://github.com/neondatabase/website/blob/main/content/docs/connect/connection-errors.md).

### Follow-up verification — 3 December 2026

- Frontend `npm run check`: typecheck, lint, formatting, 135 tests across 20 files and production build passed. Backend `npm run check`: the same checks, 51 tests across five suites and production build passed. Both dependency audits report zero vulnerabilities; the existing frontend main-chunk advisory remains.
- All 14 desktop/mobile Playwright authentication and workspace tests passed against isolated local xelen_test. After final visual adjustments, all six workspace cases passed again. Assertions cover fixed figures across calendar changes, V1/Bento URL state and browser navigation, independent sidebar state, merchant/risk pagination, chart keyboard interaction, mobile navigation, 320px/tablet/short viewport overflow, real profile persistence and zero dashboard HTTP requests.
- Local screenshots were compared with cached original PNGs: V1 and collapsed captures are 1440×1531; Bento was captured at a 1440×1877 viewport and its full page is 1440×1885. The composition and reference values match; the remaining eight-pixel content-height difference, screenshot-derived chart/calendar details, truncated source descriptions and substituted Lucide icons mean pixel-perfect accuracy is not claimed. Account identity, the Sample data label, layout controls and corrected pagination are intentional differences.
- Screenshots and a verification manifest are preserved in the ignored frontend `.design-cache/verification/static-dashboard/` directory. README files remain local. No Neon migration, seed, account change, production deployment, Git commit or push was performed by this implementation.
