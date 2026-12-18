# Payments & Finances API foundation

These APIs match the existing Super Admin Payments frontend designs. Frontend integration is deliberately not included. Existing authentication, Super Admin setup, merchant APIs, dashboard calculations, database schema and deployment settings are preserved.

## Data source and access

The source is disabled by default: `PAYMENTS_DATA_SOURCE=unavailable`. Requests return HTTP 503 `PAYMENTS_SOURCE_UNAVAILABLE` until the operator explicitly selects `figma-sample` in a development, test or staging backend environment. Production application or database environments reject sample mode at startup; the service enforces that restriction again per request. No environment file is automatically edited.

The sample provider contains the same visible values and generated sample rows as `frontend/src/features/admin/data/{payments,payment-operations,failed-payments,payment-risk,payment-reports,extended-payment-reports,report-table-config,refund-reasons}.ts`. The backend owns its snapshot; it never imports frontend code at runtime. No fixtures are inserted into PostgreSQL or Neon. Replacing the `PAYMENTS_DATA_SOURCE` provider is the boundary for later authoritative integration; production ledger and provider contracts still require approval.

Every endpoint requires a valid Bearer access token, a fresh active `SUPER_ADMIN` platform role with `platform.dashboard.read`, and a TOTP-authenticated session. Merchant, SMS and recovery-only principals cannot access these APIs. Existing `DatabaseService.platform()` rechecks the session/role inside its protected transaction and records `PLATFORM_PAYMENTS_SAMPLE_*` audit events. Existing request throttling, Origin checks, cookie-bound CSRF, JSON body limits and error handling apply. Responses are `Cache-Control: no-store`.

The existing read permission is sufficient only because preview actions cannot write financial or risk state. It is **not** authorization for future real refunds, payment retries, deletion or compliance decisions. Those require separately approved write permissions, reauthentication/idempotency policies and provider contracts.

## Common contract

All paths below follow `/api/v1/super-admin/payments` and return the existing envelope:

```json
{
  "success": true,
  "data": {
    "dataSource": "FIGMA_SAMPLE",
    "isSample": true,
    "currency": "USD",
    "moneyEncoding": "integer USD cents",
    "persistent": false
  },
  "meta": { "requestId": "correlation-id" }
}
```

Lists add `items` and `pagination: {page, pageSize, total, totalPages}`. The section values are `ledger`, `settlements`, `pending`, `refunds`, `chargebacks` and `failed`. There are 1,196 records in each of the first four sections, 238 chargebacks, 156 failed payments, 47 risk flags and 23 supplied settlement/flag-related transactions. Additional rows have explicit sample names/IDs. IDs are Figma/sample strings, never actual merchant UUIDs.

Payment `amount`, `fees`, `net`, `minimum` and `maximum` use integer cents. For example, `$342.00` is `34200`; clients convert dollar-input fields before requesting. Missing financial details use `null`, not invented zeros. Rate fields use basis points where present. Independent Figma overview, fee and item examples are not a reconciled accounting statement.

## Endpoints and screen mapping

| Method | Path                                     | Existing screen or action                                                          |
| ------ | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `/catalog`                               | Reference version, dropdown choices, reasons, threshold options and counts         |
| GET    | `/records/:section`                      | Ledger, Settlements, Pending, Refunds, Chargebacks, Failed tables                  |
| GET    | `/records/:section/:id`                  | Known transaction/settlement/other sample detail, with unavailable fields explicit |
| GET    | `/records/:section/:id/transactions`     | Itemised transactions for `settlements/STL-88453`                                  |
| GET    | `/exports/:section`                      | CSV of all filtered sample rows; pagination deliberately ignored                   |
| GET    | `/exports/:section/:id`                  | CSV of one sample                                                                  |
| GET    | `/pending/alert-threshold`               | Default 30-minute threshold and 12 sample flags                                    |
| GET    | `/risk-flags`                            | Risk Monitoring table and `{active:47, critical:4, review:12}` summary             |
| GET    | `/risk-flags/:id`                        | Flag detail; `FLG-9021` has the supplied profile/timeline                          |
| GET    | `/risk-flags/:id/transactions`           | Related transaction table for `FLG-9021`                                           |
| GET    | `/reports`                               | All five approved report choices                                                   |
| GET    | `/reports/daily?date=2027-07-15`         | Fixed Daily Report KPIs, chart and summaries                                       |
| POST   | `/reports/daily/export`                  | CSV content or client-print model, without email delivery                          |
| POST   | `/sample-actions/records/:section/:id`   | Validate flag/remove/retry/cancel-retry preview                                    |
| POST   | `/sample-actions/risk-flags/:id/dismiss` | Validate dismissal reason                                                          |
| POST   | `/sample-actions/risk-flags/:id/remove`  | Validate local sample removal; empty JSON body only                                |
| POST   | `/sample-actions/alert-threshold`        | Validate all/selected pending threshold preview                                    |
| POST   | `/sample-actions/refunds`                | Validate supplied settlement/item/reason preview                                   |

Unknown records/sections return 404. A known record with no supplied transaction relationship returns `available:false` with an empty page. Details never borrow Apex's bank, order, risk score or customer data for unrelated samples. Chargeback original-transaction IDs are not supplied, so the API does not create a fictitious relationship. `merchant.profileReference` points to the existing frontend sample profile only; it does not authorize access to a database tenant.

## Searching, filtering and pagination

`page` defaults to 1 (range 1–100000). `pageSize` defaults to 10 and permits 9, 10, 25, 50 or 100. Nine supports the visible itemised reference. Totals and final pages derive from actual fixture counts. An out-of-range page returns an empty `items` array with accurate totals, rather than silently rewriting the requested page. Empty results have `totalPages:0`.

Payment lists support:

- `q`: trimmed case-insensitive search across ID, merchant, customer, method, status, original transaction and reason; maximum 200 characters.
- Pipe-separated exact `merchants`, `customers`, `statuses`, `methods` and `reasons`, bounded to 50 values and bounded string lengths.
- Integer-cent `minimum`/`maximum`; minimum must not exceed maximum.
- Inclusive UTC `from`/`to`; `resolvedFrom`/`resolvedTo` apply to known chargeback resolution dates. Unresolved records cannot match a resolution filter.
- Whitelisted `sort` and `direction=asc|desc`. No arbitrary SQL/field names are accepted. ID provides a stable tie-breaker. Default source order is preserved when sort is absent.

Risk lists support `q`, `merchants`, `statuses`, `flagTypes`, `severities`, `from`, `to`, and sorting by ID, merchant, timestamp or status. Unsupported financial/customer/resolution filters on risk are rejected. Risk-specific filters on payment lists are rejected. Impossible or reversed dates, oversized pages, decimal/negative amount filters and unexpected DTO fields return 400.

Examples:

```text
GET /api/v1/super-admin/payments/records/failed?customers=Sarah%20Mitchell&minimum=2400&maximum=40000
GET /api/v1/super-admin/payments/risk-flags?severities=Critical%7CHigh&flagTypes=High%20refund%20rate
GET /api/v1/super-admin/payments/records/chargebacks?resolvedFrom=2027-07-15&resolvedTo=2027-07-15
```

## Stateless action previews

Every `sample-actions` response has `status:VALIDATED_PREVIEW`, `applied:false`, `affectedIds`, optional proposed status and proposed flagged IDs. It validates the requested frontend interaction without persisting it. Repeating a GET returns the unchanged source. A future frontend may apply the proposed change to its isolated local preview state; this milestone does not integrate that behavior.

```json
{ "action": "cancel-retry" }
```

Send to `/sample-actions/records/failed/TXN-78341`. Retry/cancel only applies to the Failed sample section; flag only to Pending; removal matches the other existing table actions. No payment provider is called and no retry job is scheduled.

```json
{ "minutes": 30, "applyToAll": false, "recordIds": ["TXN-88450"] }
```

Threshold options: 0, 5, 10, 15, 30, 45, 60 minutes. Zero disables automatic flags. Comparison is strictly greater than. All and explicit selection are mutually exclusive; a selected-mode request must be nonempty, unique, bounded and contain only known Pending IDs. No threshold is saved, duration aged, alert sent or monitoring job created.

```json
{ "reason": "Reviewed the illustrative discrepancy." }
```

Dismissal requires a trimmed 1–2000-character reason. It is validated but not logged, returned or stored. No real flag is closed. Removal accepts `{}` or no body and rejects extra fields.

```json
{
  "settlementId": "STL-88453",
  "transactionId": "TXN-89483",
  "reason": "Item not received",
  "initiatedBy": "Client",
  "notes": "Optional preview notes"
}
```

Refund preview verifies the supplied settlement/item relationship and one of the ten canonical frontend reasons. `initiatedBy` is Client or Merchant; notes have a 2,000-character limit and are not stored/logged. Provider eligibility, refunded-item rules, partial amounts and actual refund authorization are not invented.

## Daily Report and exports

The reference date is `2027-07-15`. Selecting another valid date changes `selectedDate` only: `referenceDate` and all reference values remain fixed, with `recalculated:false`. KPIs remain 12,847 transactions, $1.24M settled and seven active flags. Only the explicitly labelled 12:00 count is 700; other hourly counts are `null`, with illustrative relative heights for rendering.

```json
{ "date": "2027-07-16", "format": "csv", "email": "reviewer@example.test" }
```

`email` is optional for the API, validated if supplied, then discarded. It is never included in the result or queued to the outbox. `emailSent:false` is always explicit.

- CSV returns `status:CSV_READY` and `artifact: {fileName, contentType, content}` in the JSON envelope. All rows carry sample attribution; report CSV includes selected and reference dates. Spreadsheet formula prefixes are escaped. It is not an original financial document.
- PDF returns `status:CLIENT_PRINT_REQUIRED`, `artifact:null` and `printModel` containing the same Daily Report contract. A future client renders and prints it; the backend does not claim a generated binary PDF.
- Record PDF buttons similarly consume the record detail model and existing frontend print components. No undocumented receipt file is fabricated.
- All five report detail designs now have sample contracts. Authoritative production calculations and external providers remain unimplemented.

## Local usage and future integration

Set `PAYMENTS_DATA_SOURCE=figma-sample` privately in the intended ignored local/staging backend profile, then use the existing `npm run dev:local` or `npm run dev:staging` command. Do not change real authentication secrets, database role permissions or production configuration. Keep production at `unavailable` until an authoritative source is implemented. No migration or seed command is needed.

Use the normal login, MFA and access token to call these APIs. Swagger at `/api/docs` is available only where the existing environment policy allows it; `npm run openapi` refreshes the versioned machine-readable contract. Do not place a Bearer token in command history or source code. Cookie-bearing browser POSTs still require the existing allowlisted Origin and signed CSRF header.

Frontend source, Axios hooks, Vercel proxy allowlists and live configuration are unchanged. Future integration should add Admin-owned services and TanStack Query hooks, map cent filters and response envelopes, preserve cancellation/session cache cleanup, and expose sample metadata clearly. Real finance will additionally need provider contracts, an audited ledger, reconciliation, tenant relationships, approved write permissions, step-up authentication, idempotency and webhook validation. None is represented as complete by this sample API foundation.

## Weekly, Monthly, Settlement and Merchant Profitability reports

Added from Figma nodes `1292:16093`, `1292:16989`, `1293:16596`, `1293:17387` and their four export dialogs (`1294:17433`, `1294:17756`, `1294:18085`, `1294:18420`). These supplement Daily; they do not change its existing endpoints.

- `GET /api/v1/super-admin/payments/reports/:kind` — `kind` is `weekly`, `monthly`, `settlement` or `profitability`.
- `POST /api/v1/super-admin/payments/reports/:kind/export` — same selection, plus `format`, optional `sections` and optional preview-only `email`.

Read/query fields: optional `start`, `end` (real UTC calendar dates, ordered), `merchant` (exact known sample merchant for Settlement/Profitability only), `page` (1–100000, default 1) and `pageSize` (5, 10, 25, 50, 100; default 10). Monthly requires a complete calendar month, including leap-year boundaries. Missing dates use each reference period: Weekly 08–15 July 2027, Monthly 01–31 July 2027, Settlement/Profitability 01–15 July 2027. All selection is illustrative; `recalculated:false` and `referenceRange` remain explicit.

The model includes `kind`, `selectedRange`, `referenceRange`, `merchant`, `sections`, selected `kpis`, `tables` with typed column descriptors and display rows, and nullable `weeklySummary`, `financialSummary`, `riskOverview` and `settlementTotals`. Each table has independent `pagination:{page,pageSize,total,totalPages}`; supplied reference rows are followed by labelled samples up to 156. Weekly returns both revenue and top-performing tables. Out-of-range pages clamp safely. Financial cents remain integer USD cents. Reference KPI strings and percentages are presentation fixtures, not reconciled accounting totals.

Exports accept `format:csv|pdf`. Monthly sections: `financial`, `profitability`, `settlements`, `risk` (default first three). Profitability sections: `gross`, `fees`, `net` (default gross and fees). At least one valid section is required when a report offers choices; Weekly/Settlement reject optional sections. Sections omit their corresponding table columns, summary blocks and KPI metrics, including from print models. Merchant selection filters all exported table rows. CSV and PDF print models include all matching rows regardless of screen pagination. `email` is validated if supplied and is never persisted, logged, returned or sent. CSV returns content; PDF returns `CLIENT_PRINT_REQUIRED`, not a server-rendered PDF. `emailSent:false` always.

Unknown report kinds return `REPORT_NOT_FOUND` (404). Invalid dates, sections or merchants return `INVALID_REPORT_SELECTION` (400); DTO failures use the existing validation envelope. Role, TOTP, fresh-session, CSRF, audit, no-store and sample-mode restrictions are identical to existing Payments routes. No financial tables, migration, seed, provider integration, delivery job, frontend service or proxy allowlist changes are included.
