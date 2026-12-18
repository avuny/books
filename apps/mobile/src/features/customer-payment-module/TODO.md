# TODO — customer-payment-module (Sales agent, Phase 3)

Task: customer receipts list + record payment. Offline capture rule:
payment captured as pending only, 72h expiry, never Paid on the phone.

## Pending

- [ ] Wire routes: receipts list + record-payment screens under the Sales tab (coordinator — `src/app/**` is out of scope for this agent)
- [ ] Payment detail screen (server GET endpoint exists; no mobile UI yet — the list rows have no destination)
- [ ] Reverse / delete actions (server endpoints exist; no mobile UI yet)
- [ ] Server-side pagination/search on the list endpoint (today the endpoint returns every payment; search is client-side)
- [ ] Check in LTR and RTL (Arabic)

## Completed

- [x] Customer-payment module implementation — completed: 2026-12-01 14:25

- [x] Customer-payment API layer (`customer-payment-api.ts`): list/get, online create+post — completed: 2026-12-01 14:10
- [x] Capture lib (`lib/payment-capture.ts`, `lib/payment-sync.ts`): contract-validated capture patch, outbox enqueue with local PENDING row + 72h expiry — completed: 2026-12-01 14:10
- [x] List (`list/customer-payment-list.tsx`): status filter, search, pull-to-refresh — completed: 2026-12-01 14:10
- [x] Record form (`forms/record-payment-form.tsx`): online create+post, offline capture fallback on transport failure only — completed: 2026-12-01 14:10
- [x] Tests: `__tests__/customer-payment-api.test.ts` — completed: 2026-12-01 14:10

## Blocked

- (none — but see the promotion limitation below; it is a server gap, not a blocker for this UI)

## Decisions and Notes

- Submit tries online first (create DRAFT + post, mirroring the web
  dialog). The server books the ledger; the phone never marks
  anything Paid itself.
- Offline fallback ONLY on a transport error (the create never
  reached the server). A server 4xx/5xx never falls back to a
  capture — the payment may already exist as a DRAFT online, and
  capturing it again would double-pay.
- The capture patch is `CustomerPaymentCapturePatchSchema`:
  partyId, salesInvoiceId, paymentDate, method, amountMinor,
  capturedAt. Local row stays PENDING with expiresAt = capturedAt
  + 72h; the drainer never sends an expired capture
  (`src/lib/sync/mutations.ts`).
- PROMOTION LIMITATION (server gap, verified in
  `apps/server/src/api/modules/sync/sync.promotion.ts` +
  `sync.repository.ts`): `promotePayment` resolves the invoice via
  `resolveServerId`, which only reads `sync_change_log` — and only
  the sync module writes that table. A capture naming an ordinary
  posted invoice (created online) fails promotion with
  SYNC_ENTITY_NOT_FOUND ("The invoice for this payment is not
  posted yet — promote the invoice first"). Only invoices that
  themselves went through sync (offline invoice captures, promoted)
  resolve. So offline payment capture only promotes for POS-style
  sales; ordinary posted invoices must be paid online. The failure
  is visible (FAILED capture with a reason), never silent — but the
  server needs a fix (resolve server ids directly, or write
  change_log rows for online-created documents) before offline
  payment capture is generally useful.
- i18n: all copy from the wired `customer-payment`,
  `sales-invoice`, `party`, `sync`, `common`, `dashboard`
  namespaces. The list "All" chip reuses
  `sales-invoice:ui.tabs.all` — a `common:labels.all` key would be
  cleaner (contracts follow-up). No new namespace needed.

## Modified Files

- `apps/mobile/src/features/customer-payment-module/types.ts` (new)
- `apps/mobile/src/features/customer-payment-module/customer-payment-api.ts` (new)
- `apps/mobile/src/features/customer-payment-module/lib/payment-capture.ts` (new)
- `apps/mobile/src/features/customer-payment-module/lib/payment-sync.ts` (new)
- `apps/mobile/src/features/customer-payment-module/list/customer-payment-list.tsx` (new)
- `apps/mobile/src/features/customer-payment-module/forms/record-payment-form.tsx` (new)
- `apps/mobile/src/features/customer-payment-module/index.ts` (new)
- `apps/mobile/src/features/customer-payment-module/__tests__/customer-payment-api.test.ts` (new)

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

1. Sales-delivery module built (stretch) — see its TODO.md.
2. Route wiring (coordinator).
