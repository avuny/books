# Phase 5 QA — Automated verification + performance audit

- **Date:** 2026-12-01 (runs ~13:50–13:57 EET)
- **Working copy:** `~/workspace/mobile-redesign/` (plain copy — **not a git repo**; `git status` exits 128, so branch/commit identity could not be verified from the copy itself)
- **Scope:** mobile app (`apps/mobile`, Expo SDK 54 / RN 0.81) + server typecheck as insurance. Read-only; no code changed, nothing pushed.
- **Method:** commands run from the working copy as instructed; performance audit is static (grep + targeted file reads), no on-device profiling was done. Estimates in §5 are labelled as such.
- **Logs:** `qa-phase5/scratch/vitest-no-env.log`, `qa-phase5/scratch/vitest-with-env.log`, `qa-phase5/scratch/server-tsc.log`, `qa-phase5/scratch/export-ios.log`, `qa-phase5/scratch/export-android.log`; exports in `qa-phase5/scratch/export-ios/` and `qa-phase5/scratch/export-android/`.

## 1. Commands run + results

| # | Command (cwd) | Exit | Result |
|---|---|---|---|
| 1 | `npx tsc --noEmit` (`apps/mobile`) | **0** | Clean, no output. ~37 s. |
| 2 | `npx vitest run` (`apps/mobile`, no env) | **1** | 40 files: **20 failed / 20 passed**; 144 tests passed, **0 tests failed**. All 20 failures are import-time, one shared cause (see §2, F-1). |
| 3 | `EXPO_PUBLIC_API_URL=http://localhost:3000/api npx vitest run` (`apps/mobile`) | **0** | **40/40 files, 310/310 tests pass.** 22.68 s. |
| 4 | `NODE_OPTIONS=--max-old-space-size=4096 npx tsc --noEmit` (`apps/server`) | **0** | Clean, no output. ~93 s. Run as insurance: Phases 3–4 touched mobile only per CHANGELOG, and the newest `apps/server` mtimes predate the newest mobile edits; server typecheck is green either way. |
| 5 | `npx expo export --platform ios --output-dir qa-phase5/scratch/export-ios` (`apps/mobile`) | **0** | 2,273 modules bundled in 91 s. Bundle `_expo/static/js/ios/entry-92cf4a8ec39678173b82df45027be181.hbc` **7,206,620 B (7.21 MB)**; 23 assets; `metadata.json` 1.78 kB; export dir 7.0 MB total. **Zero warnings/errors in the log.** |
| 6 | `npx expo export --platform android --output-dir qa-phase5/scratch/export-android` (`apps/mobile`) | **0** | Bundle `_expo/static/js/android/entry-60e02077bd42aa3fa155023b875a6c5f.hbc` **7,200,653 B (7.2 MB)**; `metadata.json` 1.79 kB; export dir 7.0 MB total. **Zero warnings/errors in the log.** |

Notes on setup:

- `pnpm install` was **not** re-run: `node_modules` is already installed (1,913 entries under `node_modules/.pnpm`, `apps/mobile/node_modules` populated) and every command above resolved its toolchain. No global `pnpm` exists on this VM; `npx` was used.
- There is **no `vitest.config.*`** and no setup file in `apps/mobile`; `package.json` scripts are `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`.

## 2. Failures table

| ID | Severity | What | Evidence | Cause |
|---|---|---|---|---|
| F-1 | **Blocks `pnpm test` out of the box** | `npx vitest run` (no env) fails 20/40 suites at import time. **No test assertion fails** — 144 tests pass; the 20 failed suites run 0 tests. | `src/api/client.ts:19` throws `Error: EXPO_PUBLIC_API_URL is not set. See .env.example.` Every failed suite transitively imports `api/client.ts`: all 19 `*-api.test.ts` suites + `src/app/(tabs)/lib/__tests__/create-actions.test.ts`. | No `.env` file exists in the working copy (only `.env.example`, which sets `EXPO_PUBLIC_API_URL=http://localhost:3000`), and nothing in the vitest path loads it or sets a default. With the var set (command 3), all 310 tests pass. This is a test-harness gap, not a product bug — but it means a fresh checkout's `pnpm test` is red. |

No other failures. Mobile tsc, server tsc, both exports: exit 0.

## 3. Per-screen performance table

Conventions: `PAGE_SIZE = 20` wherever stated. **Zero** occurrences in `apps/mobile/src` of `windowSize`, `initialNumToRender`, `maxToRenderPerBatch`, `getItemLayout`, `onEndReached`, `removeClippedSubviews` (grep: no matches). **Zero** `React.memo` in the whole app (0 hits); `useMemo` 97 hits, `useCallback` 27 hits across `.tsx` files — row components are never memoized, so any list re-render re-renders every row. No `useInfiniteQuery` anywhere.

"Non-virtualized" below means: `FlatList scrollEnabled={false}` nested inside the scrollable `Screen` (`design-system/screen.tsx`, `scrollable` defaults to `true` → `ScrollView` with `contentContainerClassName="grow …"`). A `FlatList` with no bounded height inside a `ScrollView` renders all rows at once — virtualization is defeated and React Native logs the nested-VirtualizedList warning. (Static finding; not runtime-confirmed on device.)

| Screen (file) | Render | Fetch | Page size / paging | Verdict |
|---|---|---|---|---|
| Sales invoices (`features/sales-invoice-module/list/sales-invoice-list.tsx`) | FlatList, `scrollEnabled={false}`, in scrollable Screen — **non-virtualized** | **Fetch-all**, no pagination | None. Server returns every invoice; search filters client-side (`filterInvoicesBySearch`) | 🔴 worst — see §5 |
| Customer payments (`features/customer-payment-module/list/customer-payment-list.tsx`) | Same pattern — **non-virtualized** | **Fetch-all** | None; client-side search (`filterPaymentsBySearch`) | 🔴 worst — see §5 |
| Vendor bills (`features/vendor-bill-module/list/vendor-bill-list-view.tsx` + `vendor-bill-list.tsx`) | FlatList owns scroll (`Screen scrollable={false}`) — virtualized with RN defaults | **Fetch-all** | None; client-side search over fetched bills by number | 🔴 fetch-all, but at least virtualized |
| Vendor payments (`features/vendor-payment-module/list/vendor-payment-list-view.tsx`) | FlatList owns scroll — virtualized, RN defaults | **Fetch-all** | None; client-side search over fetched payments | 🔴 fetch-all, but at least virtualized |
| Items (`features/item-module/list/item-list.tsx` + `item-list-view.tsx`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged, `page`/`pageSize`, server search | 20; **"Load more" accumulates** pages into one growing `accumulated` array | 🟡 paged fetch, unbounded render |
| Warehouses (`warehouse-module/list/`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged | 20; accumulates | 🟡 same as items |
| Stock movements (`stock-movement-module/list/`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged | 20; accumulates | 🟡 same as items |
| Inventory adjustments (`inventory-adjustment-module/list/`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged | 20; accumulates | 🟡 same as items |
| Inventory transfers (`inventory-transfer-module/list/`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged | 20; accumulates | 🟡 same as items |
| Sales orders (`sales-order-module/list/sales-order-list.tsx`) | FlatList, `scrollEnabled={false}` — **non-virtualized** | Server-paged, server search | 20; prev/next **replaces** page | 🟡 one page rendered, but still non-virtualized (≤20 rows — low impact) |
| Purchase orders (`purchase-order-module/list/`) | FlatList owns scroll — virtualized, RN defaults | Server-paged | 20 (hardcoded in `purchase-order-api.ts:166,240`); prev/next replaces page | 🟢 |
| Parties / customers & vendors (`party-module/list/party-list.tsx`, `vendor-bill-module/vendors/`) | Party list: FlatList `scrollEnabled={false}` — non-virtualized; vendor list: FlatList owns scroll — virtualized | Server-paged, server search | 20; prev/next replaces page (party list); vendor options use `limit=50` | 🟡/🟢 low impact (≤20 rows) |
| Journal entries (`accounting-module/list/journal-list-view.tsx` + `journal-list-container.tsx`) | FlatList inside **default-scrollable** `Screen` (no `scrollable={false}` anywhere in the container) — nested in `ScrollView`, **non-virtualized** | Server-paged | Client sends `page` only; `pageSize` is the **server default** (not set by the client); prev/next replaces page | 🟡 one page, but nested-list anti-pattern |
| Chart of accounts / banking (`accounting-module/list/accounts-view.tsx`, `banking-view.tsx`) | Same nested-FlatList-in-`ScrollView` pattern — **non-virtualized** | Server-paged, server search | **200 in one page** (whole chart; `accounts-container.tsx:59`, `banking-container.tsx:53`) | 🟡 bounded by chart size (≤200 rows) |
| Financial reports (`accounting-module/reports/reports-view.tsx`) | FlatList owns scroll (`ListHeaderComponent`); sections list is small | Per-report queries, **gated by selected tab** — only the visible report fetches (`reports-container.tsx:73–90`) | n/a | 🟢 |
| Sales deliveries (`sales-delivery-module/list/`) | FlatList, `scrollEnabled={false}` — non-virtualized | Fetch-all, **parent-scoped**: `GET …/sales-orders/{orderId}/deliveries` | None, but bounded by one order's deliveries | 🟢 bounded |
| Purchase receipts (`purchase-receipt-module/list/`) | FlatList owns scroll — virtualized | Fetch-all, **parent-scoped**: `GET …/purchase-orders/{orderId}/receipts` | None, bounded by one order | 🟢 bounded |
| Purchase returns (`purchase-return-module/list/`) | FlatList owns scroll — virtualized | Fetch-all, **parent-scoped**: `GET …/purchase-receipts/{receiptId}/returns` | None, bounded by one receipt | 🟢 bounded |
| Home / dashboard (`dashboard-module/index.tsx`, `dashboard-view.tsx`, `activity-feed-list.tsx`) | `ScrollView` + `.map()` for activity rows | One `useDashboardWidget` query per visible widget + layout + sidebar (N+2 requests on mount); `recent_activity` is **server-capped at 10** (`ACTIVITY_LIMIT = 10`, `apps/server/src/api/modules/dashboard/dashboard.activity.ts:42`); each query `staleTime: 60 s`, `refetchOnWindowFocus: true` | n/a | 🟡 fan-out, see §4 |
| Notifications (`notifications-module/`) | Honest empty state | **No fetch** — no notifications endpoint exists (documented gap, `apps/mobile/TODO.md` Phase 4 gap 1) | n/a | 🟢 (nothing to fetch) |
| Detail screens (invoice, payment, account, journal, etc.) | Small `FlatList`s of lines/allocations | Single-record fetches | n/a | 🟢 except the invoice-detail compounding in §4 |

## 4. Duplicate / redundant network requests

No `useEffect` refetch loops were found, and no same-key double fetch exists (TanStack Query dedupes by key). Three genuine redundancies, all static findings:

1. **`main_chart` fetched twice on Home.** `dashboard-module/index.tsx:170` loads it once per visible widget with `DEFAULT_RANGE` (`this_month`), and `:295–298` loads it again as `chartQuery` with `CHART_RANGE` (last 12 months) for the chart section. The retry handler (`:366–375`) invalidates both keys. This is deliberate per the code comment ("main_chart is also fetched for the charts"), but it is still two requests for the same widget on every Home mount and every pull-to-refresh.
2. **Invoice detail re-downloads the whole payments list under a different key.** `useInvoicePayments` (`sales-invoice-api.ts`) fetches `GET …/customer-payments?partyId=` — the customer's entire payment history — and reduces it to allocations for one invoice. Its key is `['sales-invoices', orgId, 'payments', partyId]`, while the receipts tab uses `['customer-payments', orgId, {status, partyId}]`, so the two never share cache: opening an invoice detail re-downloads a list the app may already hold, and it downloads it in full even for a customer with years of payments.
3. **Home fan-out.** Layout + sidebar + one request per visible widget (up to 14 widgets) fire on mount; pull-to-refresh refetches layout + sidebar and invalidates all widget keys (`index.tsx:336–348`). Bounded by `staleTime: 60 s` and per-widget `enabled` gating, so this is a burst, not a loop — but on a slow connection Home is N+2 sequential-ish requests before it settles.

## 5. Fetch-all quantification (sales invoices, customer payments, vendor bills, vendor payments)

**The gap is real at every layer — confirmed, not assumed:**

- **Contracts:** `SalesInvoiceListResponseSchema`, `CustomerPaymentListResponseSchema`, `VendorBillListResponseSchema`, `VendorPaymentListResponseSchema` are all exactly `{ items: z.array(…DtoSchema) }` — no `total`, `page`, or `pageSize` (`packages/contracts/src/{sales-invoice,customer-payment,vendor-bill,vendor-payment}/schemas.ts`).
- **Server route:** `list-sales-invoices.route.ts:41` accepts only `{ status?, partyId? }` — no pagination params exist to send. The other three modules' mobile query builders likewise send only `status`/`partyId` (and vendor bills/payments have no `search` param either).
- **Server repository:** `sales-invoice.repository.ts:218+ list()` has **no `.limit()`** (the only `.limit()` hits in all four repositories are `.limit(1)` single-row lookups). Same for customer-payment, vendor-bill, vendor-payment repositories. The database returns every row, every time.
- **Client:** `useSalesInvoices` / `useCustomerPayments` / `useVendorBills` / `useVendorPayments` send no page/limit; search is a client-side filter over the full array; status tabs trigger a refetch of the full list (new key) — the "filter" is just a different full download.

**Row weight (schema field counts):** `SalesInvoiceDtoSchema` ~50 fields, `VendorBillDtoSchema` ~46, `CustomerPaymentDtoSchema` 23 fields **plus an `allocations` array per payment**, `VendorPaymentDtoSchema` 24 + allocations. Rough estimate: ~1–2 KB JSON per invoice/bill row, ~0.5–1 KB per payment row (JSON on the wire; the parsed JS objects + Zod-validated copies cost several times that in memory).

**Failure mode, in concrete terms (estimates):**

| Org size | Wire payload per list open | What the user feels |
|---|---|---|
| ~100 invoices | ~100–200 KB | Fine. |
| ~1,000 invoices (a busy org after ~1 year at ~3–5 invoices/day) | ~1–2 MB JSON, re-downloaded on every list open, pull-to-refresh, and status-tab switch | Seconds on a slow connection; Zod parsing ~1,000 fat DTOs; the non-virtualized list mounts **all 1,000 `ListRow`s at once** (invoices + customer payments) — multi-second mount, dropped frames, visible scroll jank. Every search keystroke re-runs the O(N) filter **and** the `useMemo` row-map (date + money formatting per row) and re-renders every row, because no row is memoized. |
| ~5,000+ invoices (2–3 years in) | ~5–10 MB per open | Payload + parse + full mount together are likely to cause long freezes and, on low-memory Android devices, a real risk of the app being killed for memory. Search becomes unusable (each keystroke rebuilds thousands of rows). |
| Compounding | Invoice detail fetches the customer's **entire** payment history (§4.2), so the same unbounded list is also paid for on every invoice open. | — |

There is **no cap anywhere** in the chain — no server limit, no contract page, no client page — and invoices/payments/bills only accumulate (no archival/deletion in normal use), so this degrades monotonically with the age of the business. The vendor-bill/vendor-payment lists are less exposed (they virtualize), but they still pay the full download + parse + client-side search cost on every open.

## 6. Bundle / export output

- iOS bundle 7.21 MB, Android bundle 7.2 MB — normal for an Expo SDK 54 app with this dependency set (2,273 Metro modules); no size red flag.
- Both exports: **zero warnings, zero errors** in the logs. No oversized-asset or missing-asset warnings.
- `global.css` web bundle is 0 B (expected — CSS is consumed natively via Uniwind).

## 7. Recommendations (fix vs document)

**Fix — blocks a green verdict:**

1. **F-1 (vitest env):** set `EXPO_PUBLIC_API_URL` for tests — e.g. a `vitest.setup.ts` / `setupFiles` entry, or load `.env` in the test script. One-line fix; makes `pnpm test` green on a fresh checkout. **Fix.**
2. **Fetch-all lists (4 org-wide):** add server-side pagination (`page`/`pageSize` + `total`, following the existing item/sales-order/stock-movement pattern) to sales-invoices, customer-payments, vendor-bills, vendor-payments — contracts + routes + mobile lists. This is a cross-layer change (server + contracts + mobile), so it needs an owner decision on scope/timing; it cannot be fixed mobile-only. **Fix — the one substantive blocker.**
3. **Non-virtualized lists:** give the 10 `scrollEnabled={false}` FlatLists (and journal/accounts/banking) a `Screen scrollable={false}` parent so the FlatList owns scrolling, and delete the nested-FlatList pattern. Mobile-only, small. **Fix with #2 (or before it — it halves the render cost even before pagination lands).**
4. **FlatList tuning + row memo once #3 lands:** add `windowSize` / `initialNumToRender` / `maxToRenderPerBatch` and wrap `ListRow` (and the `*-mobile-card` rows) in `React.memo`. Cheap; pointless before #3 because nothing virtualizes today. **Fix with #3.**

**Document — acceptable as known limitations:**

5. Parent-scoped fetch-all lists (deliveries, receipts, returns): bounded by one parent record; document the bound, no change needed.
6. Accounts/banking single page of 200: bounded by chart size; document.
7. `main_chart` double fetch and Home N+2 fan-out: deliberate / bounded by `staleTime`; document, revisit only if Home feels slow on real devices.
8. `useInvoicePayments` re-downloading the payments list: disappears once customer-payments paginate with a shared key strategy; until then, document.

## 8. Verdict

- **Automated verification: CONDITIONAL GREEN.** Mobile tsc clean, server tsc clean, both `expo export`s clean with no warnings, and all 310 tests pass **when the documented env var is set**. The one red item is F-1: `pnpm test` fails out of the box (exit 1, 20/40 suites) because no `.env`/setup provides `EXPO_PUBLIC_API_URL` — a harness gap, not a product failure, but it must be fixed or the CI-equivalent local command stays red.
- **Performance: NOT GREEN.** The four org-wide fetch-all lists (§5) are unbounded at every layer and two of them also render non-virtualized; the failure mode is concrete and worsens with org age. The remaining screens are acceptable: 8 lists paginate server-side, reports gate their queries, the activity feed is server-capped at 10, and the bundle is a normal 7.2 MB with clean exports.
- **Worst findings, in order:** (1) sales-invoice + customer-payment fetch-all with non-virtualized rendering and per-keystroke full-list rebuild; (2) vendor-bill + vendor-payment fetch-all (virtualized, but full download/parse/search cost); (3) 10 list screens defeat FlatList virtualization via `scrollEnabled={false}` inside a scrollable `Screen`, plus journal/accounts/banking nested the same way — and the 5 "Load more" lists accumulate pages into an ever-growing rendered array, so even paginated lists grow unboundedly on screen; (4) zero `React.memo` and zero FlatList tuning props anywhere in the app.
