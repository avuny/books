# TODO — party-module (Sales agent, Phase 3)

Task: customers list/detail/create for the Sales tab. Party is the
shared directory — the Purchases agent imports the list/form from
here for vendors; do not let another agent edit this directory.

## Pending

- [ ] Wire routes: customers list/detail/create screens under the Sales tab (coordinator — `src/app/**` is out of scope for this agent)
- [ ] Multi-contact editing (up to 10 emails/phones/addresses, web parity) — form takes one of each today
- [ ] Party options pagination in pickers (first page only today)
- [ ] Party update / deactivate / reactivate actions (server endpoints exist; no mobile UI yet)
- [ ] Check in LTR and RTL (Arabic)

## Completed

- [x] Party module implementation — completed: 2026-12-01 14:25

- [x] Party API layer (`party-api.ts`): list/get/create/options, envelope normalisers, query builders — completed: 2026-12-01 14:10
- [x] Party pure helpers (`lib/party.ts`): primary contacts, create payload builder — completed: 2026-12-01 14:10
- [x] Customers list (`list/party-list.tsx`): search, active/inactive filter, offset pagination, pull-to-refresh — completed: 2026-12-01 14:10
- [x] Party detail (`details/party-details.tsx`): roles, contacts, timestamps — completed: 2026-12-01 14:10
- [x] Create customer form (`forms/create-party-form.tsx`): online-only POST, contract-validated — completed: 2026-12-01 14:10
- [x] Tests: `__tests__/party-api.test.ts`, `__tests__/party-lib.test.ts` — completed: 2026-12-01 14:10

## Blocked

- (none)

## Decisions and Notes

- Party is NOT sync-writable (`SYNC_WRITABLE_ENTITIES` =
  sales_order, sales_invoice, customer_payment, stock_movement).
  Create posts online via `apiClient`; offline create is impossible
  without a backend change — the form shows the error and keeps its
  values instead of faking a save.
- List is role-parametrised (`role` prop, default CUSTOMER) so the
  Purchases agent reuses `PartyList`/`CreatePartyForm` with VENDOR.
- `isActive` is always sent explicitly: omitting it defaults to
  active-only server-side, so there is no server "all" filter.
- No activity feed on detail: the activity-log module has no HTTP
  routes (AUDIT.md gap 2); only created/updated timestamps are shown.
- i18n: all copy from the wired `party` + `common` namespaces. No
  new namespace needed.

## Modified Files

- `apps/mobile/src/lib/money.ts` (new — shared money/date helpers)
- `apps/mobile/src/lib/__tests__/money.test.ts` (new)
- `apps/mobile/src/features/party-module/types.ts` (new)
- `apps/mobile/src/features/party-module/party-api.ts` (new)
- `apps/mobile/src/features/party-module/lib/party.ts` (new)
- `apps/mobile/src/features/party-module/list/party-list.tsx` (new)
- `apps/mobile/src/features/party-module/details/party-details.tsx` (new)
- `apps/mobile/src/features/party-module/forms/create-party-form.tsx` (new)
- `apps/mobile/src/features/party-module/index.ts` (new)
- `apps/mobile/src/features/party-module/__tests__/party-api.test.ts` (new)
- `apps/mobile/src/features/party-module/__tests__/party-lib.test.ts` (new)

## Verification

- 2026-12-01 14:25: vitest — 61 tests pass across 8 files
  (money 10, party-api 10, party-lib 8, sales-order-api 7,
  build-payload 6, sales-invoice-api 7, customer-payment-api 10,
  sales-delivery-api 3).
- 2026-12-01 14:25: `tsc --noEmit` — 0 errors in this module.
  7 errors remain elsewhere in the app, all pre-existing and in
  files outside this agent's scope: `src/app/(tabs)/items.tsx`,
  `src/app/organization/[orgId]/items/[itemId].tsx`,
  `src/features/accounting-module/list/banking-container.tsx` (3),
  `src/features/accounting-module/list/journal-list-view.tsx`,
  `src/features/inventory-transfer-module/details/inventory-transfer-details-view.tsx`.
- No build, no device run, no live-API run — no backend was running
  for this task; verification is unit tests + typecheck only.

## Next Steps

1. Run vitest for the party tests + `tsc --noEmit`.
2. Build sales-order-module on top of `usePartyOptions`.
