# Implementation plan: accounting web

Read [README.md](./README.md) and [SPEC.md](./SPEC.md) first. One PR per phase or step to `dev`, reviewed by a bot or agent other than the author, on green CI (docs only PRs are exempt). Backend tasks (B1 to B9) are part of the plan: build them in the phase that needs them, with their own tests, never as a UI workaround. Docs fixes go in separate commits from features. Update [PROGRESS.md](./PROGRESS.md) and the `accounting` row in `docs/features/REGISTRY.md` in every PR. Typecheck, integration and e2e run in CI (`docs/TESTING.md`). Money is bigint minor units, strings on the wire. `org_id` on every query. Permissions enforced on the server. en and ar strings with parity. No emdashes in docs. Migrations take the next free number on `dev` at merge time and are generated with `drizzle-kit`, never edited by hand. Nothing in the spec changes posting templates or report math.

After any backend change run `pnpm api:generate` for the web client (`apps/web`, orval) and commit the generated files.

## Phase W0: foundations (no backend)
- Goal: an empty but real accounting area.
- Scope: route folder `routes/organization/$orgId/accounting/` with the home route and a layout; `features/accounting-module` skeleton and public surface; shared money formatter and money input in `features/lib/money/` (move the logic from `sales-order-module/lib/format-money.ts` and `purchase-order-module/lib/format-money.ts`, keep their tests, leave thin re-exports so those modules do not change behavior); `useAccountingAbilities` on top of `useResourceAbilities`; `ui` strings en and ar; remove `accounting` from `OPTIONS_WITHOUT_WEB_PAGE` in the same PR; home page with permission denied state.
- Tests: formatter unit tests (zero, negative, 0 and 3 decimal currencies, 15 digit maximum, Arabic locale with Latin digits), abilities hook, locale parity, e2e: owner sees the sidebar item and the page, a user without `read:accounting` does not see the item and gets the denied state at the URL.
- Exclusions: any data screen.

## Phase W1: chart of accounts and mappings
- Scope: SPEC 4.1 and 4.2. Create, edit, deactivate, delete with the server rules shown. Mappings page and the missing mapping banner. Trial balance call for balances.
- Backend: none required. (If the chart exceeds the list page size limit in real use, add a `tree` list mode as a new task; do not load unbounded.)
- Tests: component tests for the tree grouping and abilities; integration for the existing routes already exists; e2e: create an account, rename a system account, fail to delete a mapped account, change a mapping.

## Phase W2: journals
- Backend B1: add `accountCode` and `accountName` to `JournalEntryLineDtoSchema` (additive), repository join, mapper, locale unaffected. Test in `accounting.service.spec.ts` and `accounting.routes.test.ts`.
- Backend B4: audit read for an entry: `GET /organizations/{orgId}/journal-entries/{entryId}/history` returning created, updated, posted, reversed events with actor id and name and time, `read:accounting`. Needs a read method on the activity log port (`activity-log.port.ts`, currently write only). Test with two organizations (isolation).
- Scope: SPEC 4.3 and section 6 (`lib/source-links.ts`). List, editor, detail, post, reverse, delete draft.
- Tests: unit for the balance difference and line validation helper (mirror `accounting.rules.ts`, the server stays the authority); component tests for the grid; e2e: draft, post, reverse, closed period error, unbalanced error.

## Phase W3: periods and opening balances
- Backend B2: one time guard for opening balances. Preferred: `GET /opening-balances` status returning the posted entry id, date and actor, and reject a second post with a new error `ACCOUNTING_OPENING_BALANCE_ALREADY_POSTED` (409), enforced in the service under the organization lock (the entry already carries source type `opening_balances`). Tests: second post fails, two organizations independent, concurrent posts yield one.
- Backend B3 part 1 (read only, safe now): `GET /periods/{periodId}/close-check` returning the count and first ids of DRAFT entries in the range and whether any date in the range is not covered by a period; the close route stays as is. B3 part 2, only after the owner answers D4:  `POST /periods/{periodId}/reopen` (`update:accounting`, audited, only the latest closed period, blocked when a later period is closed). Tests for each rule.
- Scope: SPEC 4.4 and 4.5.
- Tests: e2e: create two periods, overlap error, close with a draft inside shows the warning, wizard posts once and then shows the done state.

## Phase W4: reports
- Backend B5 (trial balance period view): optional `from` on the trial balance query; response adds optional `openingDebit`, `openingCredit`, `movementDebit`, `movementCredit` per row when `from` is given. As-of behavior unchanged. Tests: opening plus movement equals closing; reversed entries net.
- Backend B6 (comparison): optional `compareFrom` and `compareTo` on profit and loss, returning a second set of totals and per line amounts, plus `groupBy=month` returning columns. Additive only. Tests: totals of the months equal the range total.
- Backend B8 (all accounts ledger): optional all accounts mode for the general ledger (omit `accountId`, paged by line, ordered by date then entry number). Test the page totals against the single account results.
- Scope: SPEC 4.6, print view, client side CSV.
- Tests: unit for CSV building (quotes, commas, minus signs, no float conversion); report integration tests comparing the screen's source numbers to the report route (the dashboard cards rely on the same services); e2e at 360, 768 and 1280 widths in light and dark, en and ar (screenshots kept as artifacts).

## Phase W5: hardening
- Backend B7 (only if D5 says so): year end closing entry design goes to a proposal in `docs/proposals/` first, not straight to code.
- Backend B9: update `apps/server/src/api/modules/accounting/SPEC.md` sections 7, 10 and 11 (new routes, eight callers exist, opening guard).
- Scope: performance of the trial balance and general ledger on a seeded organization (state the p95 and the largest chart tested), keyboard use of the journal grid, accessibility of tables and `isBalanced`, print stylesheet, empty and error states review, REGISTRY row to `done` only when all acceptance below passes.

## Order and dependencies
W0 first. W1 and W2 can run in parallel after W0 (different folders). W3 needs W2's list for the close check links. W4 needs W2 for drill through. Dashboard P4 (#219) and W0 both touch `features/lib/money` and `i18n/resources.ts`: whichever lands first creates the money lib; the other imports it (SPEC 8).
