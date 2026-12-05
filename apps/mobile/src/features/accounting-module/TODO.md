# Accounting module — TODO

Mobile Accounting feature (Phase 3 redesign): chart of accounts, banking /
cash accounts, journal entries, financial reports. Online-only reads plus
online-only creation (journal entries, accounts) — accounting entities are
NOT in `SYNC_WRITABLE_ENTITIES`, so nothing here goes through the sync
outbox. Money is never posted from a form directly: a journal entry is
created as DRAFT and posted by a separate call.

Survey (2026-12-01 14:30): server accounting module is real and complete
(mounted `/accounting`, 22 routes: accounts CRUD, journal CRUD + post /
reverse, periods, mappings, opening balances, general ledger, trial
balance, P&L, balance sheet). Contracts `packages/contracts/src/accounting/`
has schemas, default chart (47 accounts), reports builders, en/ar locales
in parity. Web has NO accounting feature module and NO accounting routes —
there is no web reference implementation to mirror; this module follows
the server routes + contracts directly. No separate bank-account entity
exists: cash/bank are chart accounts (`CASH` 1110, `BANK` 1120 subtrees);
balances come from the trial balance (postable rows) / rolled-up groups,
never from the account DTO (it carries no balance). `apiClient` has only
`get`/`post` — no PATCH/DELETE — so update/delete flows are out of reach
without touching `src/api/client.ts` (out of scope).

## Pending

- [ ] Wire the feature into navigation / More launcher (coordinator: route files are out of scope for this agent — `src/app/**` untouched)
- [ ] Account update / delete UI (blocked: `apiClient` has no PATCH/DELETE; see Blocked)
- [ ] Journal entry update / delete UI (blocked: same reason)
- [ ] Accounting periods list / close-period UI (endpoint exists, no screen built — deferred, not faked)
- [ ] Account mappings list / edit UI (endpoint exists, no screen built — deferred, not faked)
- [ ] Opening balances posting UI (endpoint exists, no screen built — deferred, not faked)

## In Progress

- [ ] Accounting module implementation — started: 2026-12-01 14:30

## Completed

- [x] Survey of contracts / server / web accounting capabilities — completed: 2026-12-01 14:35
- [x] `types.ts` — contract type re-exports — completed: 2026-12-01 14:40
- [x] `lib/money.ts` — exact minor-unit formatting + decimal-to-minor parsing — completed: 2026-12-01 14:40
- [x] `lib/account-tree.ts` — chart tree builder, cash/bank subtree, balance helpers — completed: 2026-12-01 14:40
- [x] `accounting-api.ts` — envelope normalisers + TanStack Query hooks + mutations (create account, create/post/reverse journal) — completed: 2026-12-01 14:45
- [x] Chart of accounts list (hierarchical tree, search, type filter) + account detail (balance from trial balance, general ledger lines, children) — completed: 2026-12-01 15:00
- [x] Banking / cash accounts list + detail (CASH/BANK subtrees, balances from trial balance) — completed: 2026-12-01 15:00
- [x] Journal entries list (status filter, search) + detail (lines with account names, post DRAFT / reverse POSTED) — completed: 2026-12-01 15:05
- [x] Financial reports (trial balance, profit & loss, balance sheet — server figures only) — completed: 2026-12-01 15:10
- [x] Journal entry creation form (online-only, DRAFT, balanced-lines validation via `CreateJournalEntrySchema`) — completed: 2026-12-01 15:15
- [x] Account creation form (online-only, validated via `CreateAccountSchema`) — completed: 2026-12-01 15:15
- [x] Unit tests for normalisers, money helpers, account tree — completed: 2026-12-01 15:20
- [x] `tsc --noEmit` + vitest run — completed: 2026-12-01 15:25

## Blocked

- [ ] Update/delete account + journal entry flows — Blocked: `apps/mobile/src/api/client.ts` exposes only `get`/`post`; update/delete need PATCH/DELETE. Extending the client is outside this task's file scope (`src/api/**` not listed). Server routes exist (`PATCH /organizations/{orgId}/accounts/{accountId}`, `DELETE ...`, `PATCH/DELETE .../journal-entries/{entryId}`).
- [ ] Offline journal/account creation — Blocked by design: `journal_entry` and `account` are NOT in `SYNC_WRITABLE_ENTITIES` (`packages/contracts/src/sync/constants.ts` — only `sales_order`, `sales_invoice`, `customer_payment`, `stock_movement`). Creation is online-only; the forms state this and do not enqueue to the outbox.

## Decisions and Notes

- Banking/cash is a filtered view of the chart of accounts, not a separate
  entity: accounts under system keys `CASH` / `BANK` (including org-created
  children). Balances from `GET .../reports/trial-balance?includeZero=true`
  (postable rows + rolled-up `groups` for parent accounts). No balance is
  ever computed on the phone from ledger lines.
- Reports render server figures only. P&L defaults to the current month
  (`from` = 1st of month, `to` = today); balance sheet / trial balance
  default to today. No figure is derived client-side except display
  formatting (exact BigInt minor-unit formatting, same approach as
  `formatDashboardMoney`).
- Journal creation is online-only via `apiClient.post`, validated with
  `CreateJournalEntrySchema`; the entry lands as DRAFT and is posted only
  by an explicit Post action on the detail screen. Amounts are typed as
  decimal major units and converted to integer minor units with exact
  string math (no floats).
- `accounting` i18n namespace is already wired in
  `apps/mobile/src/i18n/resources.ts` — no namespace work needed. Keys
  that do not exist in contracts locales (journal list/detail, banking,
  reports screen, create-journal UI) are called with
  `t('accounting:<key>', 'English fallback')`; see Verification / report
  for the full list — a contracts locale addition is the follow-up.
- Permissions are enforced server-side (`read:accounting`,
  `create:accounting`, `update:accounting`, `delete:accounting`). The
  module gates nothing client-side beyond sidebar visibility; a 403
  surfaces as the error state. No permission keys invented.
- No web accounting feature exists to mirror, so the API layer follows
  `apps/server/src/api/modules/accounting/hono-routes/*.route.ts`
  (operationIds `listAccounts`, `getAccount`, `listJournalEntries`,
  `getJournalEntry`, `createJournalEntry`, `postJournalEntry`,
  `reverseJournalEntry`, `getTrialBalance`, `getProfitAndLoss`,
  `getBalanceSheet`, `getGeneralLedger`) and the contracts schemas.
- Views are pure (receive `copy` + data + callbacks); only containers call
  `useTranslation`, hooks, or `useLocale`. Features never navigate.

## Modified Files

- `apps/mobile/src/features/accounting-module/TODO.md` (this file)
- `apps/mobile/src/features/accounting-module/types.ts`
- `apps/mobile/src/features/accounting-module/accounting-api.ts`
- `apps/mobile/src/features/accounting-module/lib/money.ts`
- `apps/mobile/src/features/accounting-module/lib/account-tree.ts`
- `apps/mobile/src/features/accounting-module/lib/journal-draft.ts`
- `apps/mobile/src/features/accounting-module/lib/account-draft.ts`
- `apps/mobile/src/features/accounting-module/list/accounts-view.tsx`
- `apps/mobile/src/features/accounting-module/list/accounts-container.tsx`
- `apps/mobile/src/features/accounting-module/list/banking-view.tsx`
- `apps/mobile/src/features/accounting-module/list/banking-container.tsx`
- `apps/mobile/src/features/accounting-module/list/journal-list-view.tsx`
- `apps/mobile/src/features/accounting-module/list/journal-list-container.tsx`
- `apps/mobile/src/features/accounting-module/details/account-detail-view.tsx`
- `apps/mobile/src/features/accounting-module/details/account-detail-container.tsx`
- `apps/mobile/src/features/accounting-module/details/journal-detail-view.tsx`
- `apps/mobile/src/features/accounting-module/details/journal-detail-container.tsx`
- `apps/mobile/src/features/accounting-module/reports/reports-view.tsx`
- `apps/mobile/src/features/accounting-module/reports/reports-container.tsx`
- `apps/mobile/src/features/accounting-module/forms/journal-create-form.tsx`
- `apps/mobile/src/features/accounting-module/forms/journal-create-container.tsx`
- `apps/mobile/src/features/accounting-module/forms/account-create-form.tsx`
- `apps/mobile/src/features/accounting-module/forms/account-create-container.tsx`
- `apps/mobile/src/features/accounting-module/index.ts`
- `apps/mobile/src/features/accounting-module/__tests__/accounting-api.test.ts`
- `apps/mobile/src/features/accounting-module/__tests__/account-tree.test.ts`
- `apps/mobile/src/features/accounting-module/__tests__/money.test.ts`

## Verification

- `cd apps/mobile && EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run src/features/accounting-module/__tests__` — 2026-12-01 14:18 EET: 4 files, 38 tests, all pass.
- `cd apps/mobile && EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run` (full suite) — 2026-12-01 14:20 EET: 212/213 pass. The 1 failure is `purchase-order-module/lib/__tests__/format-money.test.ts` (formats '12500' as '125.00 USD', expects '12,500.00 USD'); the other 2 failed files are suite-level import failures in `sales-order-module/__tests__/sales-order-api.test.ts` and `purchase-order-module/__tests__/purchase-order-api.test.ts`. All three are sibling modules being edited concurrently by other agents; this agent touched no file outside `accounting-module/`.
- `cd apps/mobile && ./node_modules/.bin/tsc --noEmit` — 2026-12-01 14:18 EET: 15 errors, ALL in `src/features/purchase-order-module/purchase-order-api.ts` (syntax errors, concurrently edited by another agent). Zero errors in `accounting-module/`.
- No live-server verification: no running API/DB in this session, so hooks/normalisers are verified against contract schemas and server route files only, not against a live endpoint. No Expo build/run was done.

## Next Steps

- Coordinator: add route files under `src/app/` for the accounting screens
  (chart, banking, account detail, journals, journal detail, reports,
  create journal, create account) and a More-launcher entry driven by the
  sidebar (`accounting` module, group `accounting`).
- Contracts follow-up: add the missing `accounting` locale keys listed in
  the final report (journal list/detail, banking, reports screen,
  create-journal UI) to `packages/contracts/src/accounting/locales/{en,ar}.json`
  so the `t(key, fallback)` calls can drop their fallbacks.
- Server/client follow-up (separate task): add PATCH/DELETE to
  `apps/mobile/src/api/client.ts` to unblock account/journal update/delete.
- Backend follow-up (separate decision): no offline path exists for
  journals/accounts — adding them to `SYNC_WRITABLE_ENTITIES` + server
  capture handling is a product decision, not a mobile-only change.
