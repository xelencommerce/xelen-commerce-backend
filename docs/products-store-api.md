# Products & Store and subscription API foundation

These APIs follow the completed Super Admin frontend screens. **Frontend integration is deliberately not included.** The browser continues to use its existing Figma fixtures and local interactions. No frontend source, API proxy, authentication flow, deployment setting, database schema or migration was changed.

## Access and data source

`COMMERCE_DATA_SOURCE=unavailable` is the default. Authorized requests return HTTP 503 `COMMERCE_SOURCE_UNAVAILABLE` until explicitly configured as `figma-sample` in development, testing or staging. Both application production mode and `DATABASE_ENVIRONMENT=production` reject sample mode at startup; the service repeats that check for every operation. Existing private environment files are not edited automatically.

For explicit local review only:

```bash
COMMERCE_DATA_SOURCE=figma-sample npm run dev:local
```

All endpoints require an existing Bearer session, the fresh active `SUPER_ADMIN` role, `platform.dashboard.read`, and **TOTP** authentication. Merchant users, password-only/incomplete sessions, SMS and recovery-only administrator sessions cannot access them. Existing authentication, request throttling, Origin/CSRF validation, 64 KiB JSON limit, validation whitelist and safe errors apply. Browser cookie-bearing POSTs require the existing signed CSRF cookie/header and exact allowed Origin. Responses use `Cache-Control: no-store`.

The existing `DatabaseService.platform()` rechecks the session/role inside its protected platform transaction. Successful reads and validated previews create fixed `PLATFORM_COMMERCE_SAMPLE_*` audit entries with actor/request IDs. Form reasons, note/message text and segment values are not retained in audit records. **No product, order, customer, return, inventory or subscription business state is persisted.** No sample records are inserted into PostgreSQL/Neon. The restricted runtime role, forced RLS and verified tenant machinery remain unchanged. Sample store selectors never grant access to a real database tenant.

The read permission is appropriate only because write-like operations are stateless previews. Real stock edits, return processing, deletion, messages and billing require separately approved domain models, write permissions and transaction/idempotency policies. Do not reinterpret these endpoints as real CRUD.

## Common response

The existing envelope remains:

```json
{
  "success": true,
  "data": {
    "dataSource": "FIGMA_SAMPLE",
    "isSample": true,
    "persistent": false,
    "currency": "USD",
    "moneyEncoding": "integer USD cents"
  },
  "meta": { "requestId": "request-correlation-id" }
}
```

Monetary record fields use integer USD cents; quantities and order counts are nonnegative integers. KPI `value`, `tag` and `description` fields preserve fixed source display copy rather than representing production calculations or filtered aggregates. Missing fields are omitted or explicitly null as documented by the response DTOs; they never silently become zero.

Every path below is prefixed by `/api/v1`. Swagger at `/api/docs` and `/api/docs-json`, when enabled, documents request DTOs and nested response models. `npm run openapi` exports the current schema to `docs/openapi.json`.

## Products & Store endpoints

Base: `/super-admin/products-store`.

| Method | Relative path                                                  | Screen / behavior                                                         |
| ------ | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| GET    | `/catalog`                                                     | Sample store selectors, section names, supported fields and segment rules |
| GET    | `/stores/:storeId/overview`                                    | Five section counts and fixed inventory/order/return/customer KPI cards   |
| GET    | `/stores/:storeId/filter-options/:section`                     | Actual dropdown choices and allowed range fields for the section          |
| GET    | `/stores/:storeId/records/:section`                            | Search, filters, sorting and pagination                                   |
| GET    | `/stores/:storeId/records/:section/:id`                        | Selected product, inventory, order, return or customer detail             |
| GET    | `/stores/:storeId/records/:section/:id/history`                | Catalogue pricing or inventory history only                               |
| GET    | `/stores/:storeId/customers/:id/purchases`                     | Supplied purchase history, optional value sorting and actual pagination   |
| GET    | `/stores/:storeId/customers/:id/notes`                         | Supplied general-profile notes                                            |
| GET    | `/stores/:storeId/customers/:id/conversation`                  | Supplied messages or internal notes; no external delivery                 |
| GET    | `/stores/:storeId/segments`                                    | Empty server definitions; current frontend owns a per-visit draft         |
| GET    | `/stores/:storeId/orders/:id/export`                           | Attributed CSV content or labelled client-print model                     |
| POST   | `/stores/:storeId/sample-actions/inventory/:id/adjust`         | Validate stock/reason and calculate proposed available units              |
| POST   | `/stores/:storeId/sample-actions/returns/:id/review`           | Validate approval/rejection of a Requested sample                         |
| POST   | `/stores/:storeId/sample-actions/records/:section/:id/remove`  | Validate removal intent; inventory removal is unsupported                 |
| POST   | `/stores/:storeId/sample-actions/customers/:id/notes`          | Validate note content without storing it                                  |
| POST   | `/stores/:storeId/sample-actions/customers/:id/messages`       | Validate sample reply without delivery                                    |
| POST   | `/stores/:storeId/sample-actions/customers/:id/internal-notes` | Validate conversation-note text without storing it                        |
| POST   | `/stores/:storeId/sample-actions/segments`                     | Validate definitions and compute supported sample counts                  |

`section` is `catalogue`, `inventory`, `orders`, `returns` or `customers`. The catalog lists the six exact sample store IDs; `giant-supply` is the original reference. Other stores contain explicitly named samples. `storeId` and record IDs are opaque selectors for this sample provider, **not database tenant/customer IDs**. A real merchant UUID is not resolved by these APIs. Unknown stores/records return 404; malformed selectors return 400.

Detailed original records:

- Catalogue/inventory: `WBH-001`.
- Order: `ORD-2838`.
- Return: `RTN-0341`.
- Store customer: `CUS-10482` (Sarah Johnson in this separate Admin snapshot; the existing Merchant Customer feature uses this illustrative ID for Emma Wilson).

Other records return only their own supplied row fields with `detailedReferenceAvailable=false`. They never borrow the known record's photos, contact information, history or financial fields. `variant=Black|White|Gray|Blue|Orange` is supported only for the known inventory record. Non-Black quantities, valuation, warehouse, reorder point and restock date are unavailable. The history endpoint refers to the supplied Black snapshot; there is no alternate-variant history.

Media references contain an existing frontend `assetKey`, label and `downloadAvailable=false`. They are not URLs, storage authorization or real customer uploads. Original artwork stays bundled in the frontend, and no image hosting/storage API is invented. The source lifetime-value chart has no verified numeric point series (`chartSeriesAvailable=false`).

### List query contract

Common: `q` (maximum 200 characters), `page` (1–100000, default 1), `pageSize` (5/10/25/50/100, default 10), `sort`, `direction=asc|desc`. Sorting is section-specific, documented by `/catalog`, with an ID tie-breaker. Omitted sort preserves source order. Lists return `items` and `pagination={page,pageSize,total,totalPages}`; empty results have `totalPages=0`. A page beyond the result count returns an empty list rather than fabricating rows.

| Section   | Exact-value filters, pipe-separated with at most 50 choices | Ranges / dates                                                             |
| --------- | ----------------------------------------------------------- | -------------------------------------------------------------------------- |
| Catalogue | `statuses`, `categories`, `levels`                          | `minAmountCents`, `maxAmountCents`, `from`, `to`                           |
| Inventory | `levels`, `categories`, `warehouses`                        | `minStock`, `maxStock`                                                     |
| Orders    | `payments`, `fulfillments`, `shipping`                      | `minAmountCents`, `maxAmountCents`                                         |
| Returns   | `statuses`, `reasons`, `customers`                          | `from`, `to`                                                               |
| Customers | `locations`                                                 | `minOrders`, `maxOrders`, `minAmountCents`, `maxAmountCents`, `from`, `to` |

Date strings are real `YYYY-MM-DD` calendar days and inclusive. Customer dates filter last purchase; catalogue dates filter creation; return dates filter request date. Impossible dates, reversed bounds, unknown choices and wrong-section fields are rejected. Stock/order bounds are whole units up to 10,000,000; amount bounds are integer cents up to 1,000,000,000,000. Frontend dollar input will require a deliberate cents conversion when integration is approved.

History accepts page/pageSize and `direction=asc|desc` (date order, default desc). Purchases additionally accept `sort=cents` and direction. Conversation accepts `kind=messages|notes`, default messages. Unprovided conversations return `available=false`, an empty list and `deliveryAvailable=false`.

### Action requests and truthful results

- Stock: `{ "current": 340, "reserved": 241, "reason": "Inventory review" }`, optional supported variant. Reserved cannot exceed current; selected quantities must be supplied. The result contains proposed `available=99` and `change=95`. Subsequent GET still reports current stock 245.
- Return: `{ "decision": "Approved" }` or Rejected. Non-Requested records return 409.
- Removal: `{ "action": "remove" }`. Subsequent GET still returns the record.
- Note/message: `{ "text": "Sample review text" }`, trimmed nonblank, maximum 2000 characters. No attachment, AI generation or provider API is invoked. Text is not echoed or retained by the preview service.
- Segments: `{ "segments": [{ "id": "local-1", "name": "VIP", "rule": "Spent over", "value": "1000" }] }`, maximum 20. IDs are optional local selectors; IDs and case-insensitive trimmed names must be unique. Spent over accepts USD decimal text with at most two places; Inactive for accepts whole days up to 100000 using the July 30, 2027 reference date; Purchased category accepts a label but returns `count=null`, `countAvailable=false` because no purchase-category records are supplied. Definitions are not saved or applied as real customer tags.

All successful previews return HTTP 200 and:

```json
{
  "status": "VALIDATED_PREVIEW",
  "applied": false,
  "deliveryAttempted": false,
  "action": "stock-adjustment",
  "recordId": "WBH-001"
}
```

They also retain the common sample metadata and may include proposed fields. This response is deliberately **not** a business-operation success. Repeating a preview cannot mutate another administrator's samples. Normal fixed audit entries are the only database writes.

### Exports and reference inconsistencies

`format=csv` (default) returns escaped CSV content in the JSON envelope with attribution and filename. `format=pdf` returns `binaryAvailable=false` and a `printModel` for a future approved frontend print action. No binary PDF, email or background export job is produced.

Known source inconsistencies remain explicit: catalogue aggregate stock and inventory Black stock differ; inventory valuation uses the separately displayed $89.00, not catalogue $89.99. Catalogue detail creation date and list creation date are independent reference values. Return overview is Requested while historic merchant decision is Approved. The known order says no returns while an independent return snapshot references it. Sarah's summary reports twelve orders but only five purchases are supplied and paginated. Only four completely visible chat messages are transcribed. None of these fixed references should be used as reconciled financial or audit data.

## Subscription overview endpoints

Base: `/super-admin/subscriptions`.

| Method | Relative path | Result                                                             |
| ------ | ------------- | ------------------------------------------------------------------ |
| GET    | `/overview`   | Four fixed KPI cards; billing/editor capabilities explicitly false |
| GET    | `/plans`      | Four plans, search/status filtering, sorting and actual pagination |
| GET    | `/plans/:id`  | Selected plan and feature-count summary                            |

Plans: `basic` ($49.00, 412 merchants, 8/17 features), `pro` ($149.00, 286, 13/17), `premium` ($299.00, 94, 17/17), `starter-legacy` ($19.00, zero, 4/17, Inactive). These are sample counts and prices, not billing-provider subscriptions. Query fields: page/pageSize, q, `status=Active|Inactive`, `sort=name|cents|updated`, direction. Unknown plans return 404.

The supplied screen does not define plan editors, the seventeen feature definitions, assignment workflows, annual prices, billing providers or charging contracts. Therefore there are no invented create/update/delete/charge endpoints. `planEditingAvailable`, `featureConfigurationAvailable`, `featureDefinitionsAvailable` and `billingAvailable` communicate the relevant limitations. This scope does not implement the Merchant portal's subscription integration.

## Ownership and future integration

`src/modules/super-admin/commerce/` owns controllers, request/response DTOs, services, immutable sample adapter and fixtures. The backend snapshot comes from the existing frontend `data/{products-store,store-customers,store-details,store-returns,subscriptions}.ts` plus table/filter definitions; there is **no runtime dependency on the frontend repository**. Snapshot version: `figma-products-store-2026-12-21`.

`COMMERCE_DATA_SOURCE` (dependency-injection token) and `CommerceDataSource` form the replaceable source boundary. Source implementations must return record-specific data and explicit unavailable fields. Future persistent commerce requires approved schemas, composite tenant foreign keys, tenant-scoped transactions/RLS, restricted runtime permissions, appropriate write authorization and integration tests before production is enabled. No such migration is applied in this milestone.

Shared pure date validation, pagination and CSV escaping now live in `src/common/utils/sample-query.ts`. Payments preserves its existing exports and contracts, with regression coverage. No Redux, new dependency or external integration is added.

Frontend integration remains a separate step: keep current sample rendering, hooks and Axios proxy untouched until approved. Later use TanStack Query and the existing credentialed transport; never send real tenant IDs or treat a sample-action response as a completed write.

## Verification

`npm run check` covers strict typecheck, ESLint, formatting, Jest unit/integration tests and production build. `npm audit --audit-level=moderate` is also required. Integration tests fail closed unless both test URLs target isolated local `xelen_test`; never run them against Neon/shared staging/production. Existing auth/MFA, administrator setup, session security and tenant isolation remain in the suite.

The new cases cover counts and immutability, query/DTO validation, cents/quantity/date filtering, unknown records, per-store/reference separation, unavailable variants, histories and actual pagination, source gating, CSRF and role restrictions, stateless actions, private text exclusion, no provider delivery, no business-record changes, audit records and OpenAPI models/paths. Real payment/social/storage integrations and real persistent commerce are not claimed.

### Machine-readable errors

| HTTP    | Code                                                                                                             | Meaning                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 400     | `VALIDATION_ERROR`                                                                                               | Invalid/missing DTO fields, unexpected properties or unsupported enum values          |
| 400     | `INVALID_FILTER`, `INVALID_DATE_RANGE`                                                                           | Unsupported section predicate/sort, unknown choices, invalid dates or reversed ranges |
| 400     | `UNSUPPORTED_VARIANT`, `HISTORY_NOT_SUPPORTED`, `ACTION_NOT_SUPPORTED`                                           | Operation is outside the supplied reference capability                                |
| 400     | `INVALID_STOCK_RANGE`, `DUPLICATE_SEGMENT`, `INVALID_TEXT`                                                       | Proposed values fail domain validation                                                |
| 401/403 | Existing authentication/authorization/CSRF codes                                                                 | Complete the existing authorized TOTP session and browser security flow               |
| 404     | `SAMPLE_STORE_NOT_FOUND`, `SAMPLE_RECORD_NOT_FOUND`, `SAMPLE_PLAN_NOT_FOUND`                                     | No matching sample in the selected namespace                                          |
| 409     | `VARIANT_REFERENCE_UNAVAILABLE`, `STOCK_REFERENCE_UNAVAILABLE`, `RETURN_NOT_PENDING`, `CONVERSATION_UNAVAILABLE` | The selected reference cannot support the preview                                     |
| 503     | `COMMERCE_SOURCE_UNAVAILABLE`                                                                                    | Data source is disabled or production gating blocks samples                           |

Verified on 22 December 2026: `npm run check` passed all **99 tests across nine suites**, strict typecheck, ESLint, formatting and build. Tests used only the guarded local `xelen_test` database, preserving the existing auth/MFA/admin-setup/session/RLS coverage. `npm audit --audit-level=moderate` passed with zero moderate/high/critical advisories; the existing low minimatch development-dependency advisory remains. OpenAPI contains 21 additional operations; existing paths and response schemas remain semantically unchanged. No real provider delivery or production commerce verification is claimed. Existing Jest/Node dependency deprecation notices are non-failing and were not hidden or fixed through unrelated upgrades.
