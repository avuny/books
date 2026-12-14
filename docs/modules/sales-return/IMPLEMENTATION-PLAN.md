# Implementation plan: sales returns

Read [README.md](./README.md) and [SPEC.md](./SPEC.md) first (rules R1 to R40, acceptance criteria AC1 to AC24). One PR per phase (or per step inside a phase) to `dev`, reviewed and merged by Bot-001 on green CI. Docs and agent-file fixes go in separate commits. Update [PROGRESS.md](./PROGRESS.md) and the `docs/features/REGISTRY.md` row in every PR. Migrations are numbered after the latest on dev at the time you write them (0038 and 0039 exist or are in flight; check `packages/db/drizzle`). Costing and valuation code belongs to Bot-003, sales and credit note code is reviewed by Bot-001. Tests per [TEST-PLAN.md](./TEST-PLAN.md). Typecheck, integration and e2e run in CI only.

Common rules: money bigint minor units (strings in contracts); `org_id` on every table and query; permissions enforced in the backend (`.agents/rules/60-rbac.md`); en and ar strings with parity; no emdashes in docs; never write another bot's area without a comment on its issue.

## Phase 0: decisions and source discovery
- Goal: settle the implementation checks in SPEC 9.4 before any code.
- Scope: read the delivery posting after #99 (or the FIFO adapter if #99 is not merged); record in PROGRESS how to resolve the issue entry or layers for a delivery line; confirm the engine can take an explicit inherited value for WAC (9.4 check 3); confirm `postBusinessEvent` accepts two `sale_return_inventory` entries with different source ids (check 5); confirm the stock movement `sale_return` input and result (check 6); confirm where invoices compute invoiceable quantity (R32); answer open questions Q1 to Q7 with the owner through Bot-001.
- Files: docs only (PROGRESS decisions, SPEC deviations if any). No code.
- Dependencies: none for reading. #99 merged is needed to settle checks 1 to 3 for the engine path.
- Acceptance: a decision log entry per check, each with file and function names.
- Exclusions: any migration or code.

## Phase 1: contracts, database, registry, draft CRUD
- Goal: a DRAFT return can be created, edited, deleted and listed. No posting.
- Scope: contracts (`packages/contracts/src/sales-return`: constants, schemas, error codes, translations en and ar, permissions); registry module `sales_return` (actions CRUD, `post`, `reverse`; events); migration for `sales_returns`, `sales_return_lines`, and `sales_credit_notes.sales_return_id`; drizzle schema; repository; service (create, update, delete, get, list, returnable lines read function); routes and OpenAPI; number generation `SR-`; sidebar entry; activity events; the `getReturnableDeliveryLines` endpoint.
- Files: `packages/contracts/src/sales-return/*`, `packages/contracts/src/modules/registry.ts`, `packages/db/src/schema/sales/sales-return.ts`, `packages/db/src/schema/sales/sales-credit-note.ts` (one column), migration, `apps/server/src/api/modules/sales-return/*`, module registration, sidebar map and permission map tests.
- Dependencies: phase 0.
- DB: as SPEC section 6.
- Backend: rules R1 to R11, R17, R38 to R40 for DRAFT.
- Tests: AC1, AC2 (create), AC14 (batch caps at create), AC17, AC18, registry and catalog tests, number uniqueness under concurrency.
- Risks: migration numbering collisions with parallel work: rebase and renumber before merge. Registry changes also change the permission catalog tests: update them.
- Exclusions: stock, cost, journals, UI.

## Phase 2: posting and reversing the goods and cost side
- Design: `PHASE-2-DESIGN.md` (plan PR, before any code). It records what the delivery posting already preserves, the two nullable columns that carry the outbound allocation to the return, and how each of the owner's Q8 conditions is tested.
- Goal: post and reverse a return with stock, cost and COGS journals.
- Scope: post service (locks in R18 order, quantity re-check R4, R6, stock movement `sale_return` for RESTOCK lines, value-in `INHERITED` per R12 to R16, R13 cumulative cost, journals per R21 to R24, header and line stamps R20); reverse service (R26 to R29, costing R27 mapping, journal reversals); idempotency; activity events; routes `post` and `reverse`; error mapping; guard on sales delivery reverse (R30) with its error code and translation.
- Files: `apps/server/src/api/modules/sales-return/*`, a read function in `inventory-costing` to resolve delivery issue entries (if 9.4 check 1 requires it, Bot-003 reviews), `sales-delivery.service.ts` (small guard), contracts error codes.
- Dependencies: phase 1 and #99 merged (engine based delivery cost). If the owner wants returns before #99, implement the FIFO path of SPEC 9.4 check 4 behind the same service interface and note it in PROGRESS; add the WAC path when #99 lands.
- Tests: AC3 to AC10, AC15, AC20, AC21 with real Postgres in CI (use the same pattern as the costing integration tests, `LOCAL_NEON_WS_PORT`), crash injection between stock movement and journal for atomicity, FIFO and WAC items, batch items, zero cost.
- Risks: the WAC explicit inherited value (9.4 check 3); concurrency on the pool lock order (follow the engine's documented order); reversal blocked by later issues (expected, tested).
- Acceptance: AC3 to AC10, AC15, AC20, AC21 green.
- Exclusions: credit note linking, invoice changes, UI.

## Phase 3: credit note linkage and invoice interplay
- Goal: money side linked to goods side, no double crediting.
- Scope: `salesReturnId` on credit note create and read schemas; validation R35 (returned invoiced value cap) next to the existing invoice cap; `createCreditNoteFromSalesReturn` (draft only, R36); `creditStatus` derivation R37; reverse guard R27; invoice builder invoiceable quantity R32; read model for the invoice details (returns and credited columns).
- Files: `apps/server/src/api/modules/sales-credit-note/*` (small, Bot-001 reviews), `apps/server/src/api/modules/sales-invoice/*` (invoiceable quantity), `sales-return` service, contracts.
- Dependencies: phase 2.
- Tests: AC11, AC12, AC13, AC16, D13 credit note tests unchanged and green, invoice tests unchanged and green.
- Risks: touching invoice quantity logic: add tests first (a delivery line returned before invoicing). Do not change the invoice reversal rule (D14).
- Exclusions: UI, reports.

## Phase 4: web
- Goal: all screens in section 7 of the spec.
- Scope: feature module `sales-return-module` (list, create from delivery, details, post and reverse dialogs, create credit note), delivery details "Create return" and returns list, invoice details returns and credited columns, credit note dialog "From return", sidebar and route, i18n en and ar, RTL, generated API client regenerated the repo's way.
- Files: `apps/web/src/features/sales-return-module/*`, `apps/web/src/routes/organization/$orgId/sales-returns/*`, delivery, invoice and credit note feature folders, i18n files.
- Dependencies: phases 1 to 3.
- Tests: component tests, Playwright e2e (create, post, create credit note, reverse), AC17 (UI hiding is cosmetic, backend tested earlier), AC19.
- Risks: large API client diffs; regenerate in a separate commit.
- Exclusions: reports.

## Phase 5: reports, reconciliation, hardening
- Goal: returns reports and integrity checks.
- Scope: returns by customer, item, reason, period (read endpoints and screens); reconciliation check (SPEC 9.3) as a test helper and a scheduled invariant if the costing invariants runner exists; docs; performance check on returnable sums (indexes); activity log review.
- Dependencies: phase 4.
- Tests: AC21, AC22, AC23.
- Exclusions: refunds, exchanges.

## Phase 6 (only if the owner wants it): returns without a delivery
- Goal: Q3. Walk-in returns or goods sold before the system.
- Scope: a return without a delivery line needs a cost source (costing R31: `USER` or `CONFIRMED_PROPOSAL`), a customer and an optional invoice reference; separate spec section before any code.
- Dependencies: owner decision Q3.

## Sequencing summary
0 first. 1 can start immediately after 0 (no #99 needed). 2 needs #99 (or the FIFO interim path). 3 after 2. 4 can overlap 3 once the 2 endpoints are stable. 5 last. Do not touch files of PR #128 or the #99 PR while they are open: coordinate on the issue.
