# Repository analysis for import / export

Read from the repo on 2026-11-28 (branch dev after PR #129, migrations up to 0037). Paths are real. "Evidence" names the file or symbol so you can re-check in seconds.

## 1. Setup and verification

- Not run: build, typecheck, lint, unit and integration tests. This task changes docs only and the project has no local Postgres, so typecheck, integration and e2e run in CI only (docs/TESTING.md). CI on dev was green for every merged PR up to #129 (all suites: typecheck and build, unit, API integration, platform API integration, web e2e).
- No dependency was installed and no manifest or config was touched.
- Setup blockers for the implementer: integration tests need the docker compose test stack (`apps/server/docker-compose.test.yml`, with the `wsproxy` service added by PR #124 for real transactions). Nothing else blocks.

## 2. What exists

| Area | Fact | Evidence |
|---|---|---|
| Monorepo | pnpm + turbo. `packages/contracts` (zod schemas, constants, errors, locales), `packages/db` (drizzle schema and migrations), `apps/server` (Hono API on Cloudflare Workers), `apps/web` (React, TanStack Router). Contracts first: contracts import nothing from api or web. | AGENTS.md, `.agents/rules/00-architecture.md` |
| API shape | Per module: `hono-routes/<verb>-<resource>.route.ts`, `*.service.ts` returning `Result<T, Code>`, `*.repository.ts`, `*.errors.ts`, `*.mapper.ts`, `deps.ts`. Handlers hold no business logic. Lists are offset paginated (`page`, `pageSize`, `total`). | `.agents/rules/20-api-routes.md`, `apps/server/src/api/modules/party/` |
| Transactions | `repo.transaction`. In production the WebSocket pool driver gives real transactions. Tests get real transactions only when `LOCAL_NEON_WS_PORT` is set (CI sets it for the API integration job). `abort`/`abortable` in `createFailureKit` throw inside a transaction to roll back after a write. | `packages/db/src/client.ts`, `modules/shared/service-helpers.ts`, `docs/proposals/real-transactions.md` |
| Permissions | RBAC key `action:resource`. Modules and actions are declared once in `packages/contracts/src/modules/registry.ts`; the permission catalog, activity log actions and sidebar derive from it. Deny beats allow. Services check permission first. Owner has implicit full access. | `.agents/rules/60-rbac.md`, `role/permission-catalog.ts` |
| Tenant isolation | Every table has `org_id`; foreign keys are composite `(org_id, id)`. | `packages/db/src/schema/*` |
| Money | Integer minor units (bigint in DB, strings in contracts). Quantities `numeric(18,6)` as decimal strings. Rates in basis points (`taxRateBps`, `discountRateBps`). | `_helpers.ts`, `sales-order/schemas.ts` |
| Numbering | Server generates document numbers (`INV-000001`, `BILL-`, `PR-`, `PS-`, `CP-`). Clients cannot send a number. Max-suffix + 1 with retry; a `document_sequences` proposal exists. | `CreateSalesOrderSchema` comment, `docs/proposals/document-sequences.md` |
| Accounting | `postBusinessEvent` (service to service), `createJournalEntry`, `postJournalEntry`, `reverseJournalEntry`, `postOpeningBalances`, `postInventoryOpeningBalance`. Periods can be closed. Journal unique on `(org, source type, source id)`. | `modules/accounting/accounting.service.ts` |
| Inventory | All stock changes go through `stockMovementService.post`. Costing engine (FIFO layers and weighted average pool) is being merged (inventory-costing, dev after PR #124). Opening stock is posted by the item service with a cost per line. | `modules/stock-movement`, `modules/inventory-costing`, `item-opening-stock.ts` |
| Background | `scheduleBackground(task, c)` with adapters `waituntil` (Workers), `node`, `inline` (tests). Fire and forget after the response. | `apps/server/src/api/background-runner.ts` |
| Audit | `writeAuditEvent` (user audit), organization `ActivityLog` port (append only, written by modules, never straight to the table). | `modules/audit`, `modules/activity-log` |
| Plans and limits | `limit.*` entitlements exist as a concept (`LIMIT_UNLIMITED = -1`). Feature gating is planned (SaaS phases). | `contracts/src/entitlement` |
| Web | `packages/ui/src/blocks/data-table` (server paged tables, filters, bulk bar), `blocks/multi-step` (stepper), `blocks/form`, `modal`. Feature folders `<name>-module` with pure views and containers. Two locales always (en, ar). | `.agents/rules/30-web-features.md`, `50-i18n-rtl-a11y.md` |
| Existing import or export | None. A search for csv, xlsx, multipart, FormData, R2, queues and cron in `apps` and `packages` found no import/export feature, no file upload field and no storage binding. | repo search 2026-11-28 |
| Worker config | `apps/server/wrangler.jsonc` has only vars. No R2, KV, Queues, Durable Objects or cron. Production is known to hit Cloudflare error 1102 (CPU) on bcrypt sign-in and to refuse requests with too many DB calls ("too many subrequests"). | `wrangler.jsonc`, `docs/ops/prod-monitoring.md` |

## 3. What is missing (and why it changes the design)

| # | Gap | Effect on import / export | Proposed fix (not done here) |
|---|---|---|---|
| G1 | Items have no SKU or code. Unique key is `lower(name)` per org. | QuickBooks Online, Zoho Books and Odoo all key products by name plus SKU or reference. SKU cannot round trip. | Owner decision 2026-11-28: add `sku` and `barcode` to items (phase 0, see IMPLEMENTATION-PLAN.md). Customers and vendors get no code: they keep name plus external id matching. |
| G2 | Parties have no code or external reference. Only `displayName` (indexed, not unique), `taxNumber`, `legalName`. | Duplicate display names are legal, so name matching is ambiguous by design. | Match by external id first, then tax number, then exact name only when unique. Ambiguity blocks the row (R17). |
| G3 | No external id table. | Re-import and round trip need stable ids. | New `external_identifiers` table (data-and-api.md). |
| G4 | No tax rate master. Tax is `taxRateBps` per line. | "Tax Code" columns cannot resolve to a record. | Tax code mapping lives in the mapping template as a value map to basis points. A tax master is a future refactor. |
| G5 | One currency per organization (`organizations.default_currency`); `currency` column on documents; no exchange rates. | Foreign currency rows cannot be converted. | Reject rows whose currency differs from the org currency (R20). Multi-currency is out of scope. |
| G6 | Sales invoices require a sales order, a delivery and delivery lines (`sales_invoice_lines.sales_delivery_line_id` not null). Vendor bills require receipt lines (`purchase_receipt_line_id`). Credit notes and payments allocate to those. | A standalone historical invoice or bill cannot be created through the services. | Phase 9 produces a proposal `docs/proposals/historical-documents.md`; owner decides. Until then: no document import for invoices, bills, deliveries, receipts. Opening AR and AP come from opening journal balances. |
| G7 | No file storage and no queue. | Raw file retention and large async jobs have no home. | Postgres staging for the first release; R2 and Queues are phase 15 (owner must create resources, current Cloudflare token is read-only). |
| G8 | No spreadsheet or CSV library in any manifest. | Parsing and XLSX need a dependency. | Owner approved an XLSX library on 2026-11-28. Recommended packages and open checks: IMPLEMENTATION-PLAN.md "XLSX library". |
| G9 | Document numbers are server generated only. | Imported documents cannot keep source numbers. | Store the source number as external id plus a `customerReference` or note field where one exists. |
| G10 | Batches and serials: batches exist (`batches`), serials do not. | Serial import is unsupported. | Out of scope. |
| G11 | No export permission action. | `read:*` is the only gate today. | Add per-entity `import` and `export` actions (`import:item`, `export:item`) in the module registry (security.md). Owner decision 2026-11-28. |
| G12 | Costing is mid-merge (PR #128 pending: adjustments costed by the engine). | Inventory adjustment import must wait for it. | Phase 9 depends on #128 being on dev. |

## 4. Reuse, refactor, create

Reuse as is: module services (create/update/confirm paths), `Result` and `createFailureKit`, `scheduleBackground`, the module registry for permissions and sidebar, contract schemas (`Create*Schema`) as the row validators, data-table and multi-step UI blocks, activity log port, locale parity script.
Refactor (small, separate PRs, listed in IMPLEMENTATION-PLAN.md phase 0): export the natural-key lookups that services already do privately (for example item by name, account by code) as repository functions the resolver can call in batch; make `scheduleBackground` return a handle usable by a chunk runner; expose a `dryRun` option on the create services that already validate before writing, only where a service can do it without side effects (otherwise the validator runs the contract schema plus read-only checks).
Create: contracts module `data-exchange`, tables for jobs, rows, templates, external ids and export files, module `apps/server/src/api/modules/data-exchange`, web feature `data-exchange-module`, entity descriptors per supported entity, profiles, fixtures.

## 5. Problems found in the current app (documented, not fixed)

- P1: items have no SKU or barcode today (G1). The owner approved adding both; until phase 0 ships, item matching is by name and external id.
- P2: duplicate party display names are allowed. Impact: name based resolution must stop on ambiguity.
- P3: document numbering retries under load (proposal exists). Impact: bulk draft creation will hit `number_taken` retries; chunks must stay small and sequential per document type.
- P4: before PR #124, tests could not prove rollback. Impact: none now; the import row transaction tests need `LOCAL_NEON_WS_PORT`.
