# Phase 5 QA fixes — forms, error mapping, success feedback

Agent: Phase 5 QA fix agent (forms). Started 2026-12-01 ~16:00 EET.
Scope: `apps/mobile/src` only. No push/merge/rebase — coordinator pushes.
Do NOT touch: sync engine, server pagination, auth, locale files, i18n/contracts.

## Task overview
Fix the QA findings in `qa-phase5/04-forms-offline.md` (forms + error mapping)
and the success-feedback gap in `qa-phase5/03-navigation-permissions-states.md`.

## Pending
- (none)

## In progress
- (none)

## Completed
- [x] 1. ApiError parses response body — completed: 2026-12-01 16:05 (client.ts + `src/lib/api-errors.ts` + 6 unit tests pass; containers updated per-form as they are touched). Journal/account detail containers' `error.message` leaks replaced with `serverErrorMessage`.
- [x] 2. Party form silent failure — completed: 2026-12-01 (every schema field error renders; 9/9 party-lib tests pass).
- [x] 3. Per-field errors for the 8 single-string forms; contracts schemas wired for PO/VB/VP/PR/customer-payment — completed: 2026-12-01 14:15 (PO 23/23, VB+VP 21/21, PR 14/14, accounting 40/40 tests pass; journal/account builders now return all issues per field).
- [x] 4. Selector in-sheet search (component + pure filter + 4 tests pass) — completed: 2026-12-01 16:10; call-site `searchable={false}` for sales-order + customer-payment workaround selectors.
- [x] 5. Sticky bottom actions — completed: 2026-12-01 14:15 (Screen `footer` prop for PO/VB/VP/PR/customer-payment/party/sales-order; journal + account forms render their own ScrollView + sticky footer, item pattern, containers render the form directly in the success branch).
- [x] 6. Toast component + success feedback — completed: 2026-12-01 14:15 (Toast + host in root layout; `showToast` wired into item, party, sales order, customer payment, PO, VB, VP, PR, journal, account, adjustment, transfer).
- [x] 7. Confirm dialogs: journal Post/Reverse (Dialog, adjustment/transfer pattern), customer-payment posting — completed: 2026-12-01 14:17.
- [x] 8. Idempotency-Key on online customer-payment create — completed: 2026-12-01 (client sends UUIDv7 `Idempotency-Key`; server route does NOT read it — see Decisions).
- [x] 9. Keyboard types — completed: 2026-12-01 14:16 (`numbers-and-punctuation` on journal/adjustment/transfer date inputs; all other forms already had correct types; account form has no numeric/date/email/phone field).

## Decisions and notes
- Server error body shapes (verified in code): domain errors
  `{success:false, code, message, type:"domain"}` (`packages/hono/src/result/handle-result.ts`);
  request-validation errors `{success:false, type:"validation", code:"VALIDATION_ERROR", message, errors:[{path,code,message}]}` (422, `create-openapi-router.ts`).
- Contracts locales carry `errors.<CODE>` per module (en+ar) — containers map `ApiError.code` to that copy first, then fall back to the server's message, then the generic copy.
- Server customer-payment create route (`apps/server/.../customer-payment/hono-routes/create-customer-payment.route.ts`) does NOT read an `Idempotency-Key` header — only `POST /sync/mutations` does. Client sends the header; the server ignores it today (no dedupe without server work). Do not claim protection.
- Toast copy: use existing `common:msgs.create` ("The {thing} has been created successfully", en+ar) with a per-form singular noun from existing locale keys where one exists, else `t(key, 'English fallback')` (the established pattern for missing keys, cf. journal-create-container).
- No `@testing-library/react-native` in the app — Selector search is tested via an exported pure filter function, not a render test.
- Toolchain: no `pnpm` on PATH in this VM; run `./node_modules/.bin/tsc --noEmit` and `./node_modules/.bin/vitest run` from `apps/mobile`, with `EXPO_PUBLIC_API_URL=http://localhost:3000/api`.
- Journal/account forms are pure views (copy from containers) — their sticky footers follow the item-form pattern (form owns SafeAreaView + ScrollView + footer; container renders the form directly in the success branch, Screens kept for loading/error branches). No test asserted on the old `journal-create-screen` / `account-create-screen` testIDs.
- `EXPO_PUBLIC_API_URL` is still required for the vitest run (client.ts throws at import when unset) — the parallel harness fix had not landed as of 2026-12-01 14:17.
- Open: the i18n harness test `src/i18n/__tests__/keys-resolve.test.ts` (parallel agent's file) fails on 4 new keys used with English fallbacks by the journal confirm dialogs: `accounting:journalDetail.postConfirmTitle`, `.postConfirmDescription`, `.reverseConfirmTitle`, `.reverseConfirmDescription` (en+ar missing). Locale files are out of this agent's scope — the locale owner must add them to `packages/contracts/src/accounting/locales/{en,ar}.json`. Dialogs render correctly via fallbacks meanwhile.
- Open (not mine): `tsc --noEmit` reports 3 errors in the parallel agent's `src/i18n/__tests__/keys-resolve.test.ts` (`node:fs`/`node:path`/`node:url` need `@types/node`). No errors in any file this agent touched. The earlier pre-existing dashboard `home.test.ts` type error is gone from tsc output (fixed elsewhere since).

## Modified files
- `apps/mobile/src/api/client.ts`, `src/api/__tests__/client.test.ts` (new)
- `apps/mobile/src/lib/api-errors.ts` (new), `src/lib/validation.ts` (new), `src/lib/__tests__/api-errors.test.ts` (new)
- `apps/mobile/src/design-system/toast.tsx` (new), `selector.tsx`, `lib/selector-options.ts` (new), `__tests__/selector-search.test.ts` (new), `screen.tsx`, `index.ts`
- `apps/mobile/src/app/_layout.tsx` (ToastHost mounted)
- `apps/mobile/src/features/party-module/lib/party.ts`, `forms/create-party-form.tsx`, `__tests__/party-lib.test.ts`
- `apps/mobile/src/features/sales-order-module/lib/build-payload.ts`, `forms/create-sales-order-form.tsx`, `__tests__/build-payload.test.ts`
- `apps/mobile/src/features/customer-payment-module/lib/payment-capture.ts`, `customer-payment-api.ts`, `forms/record-payment-form.tsx`, `__tests__/customer-payment-api.test.ts`
- `apps/mobile/src/features/purchase-order-module/lib/purchase-order-draft.ts` (new), `lib/__tests__/purchase-order-draft.test.ts` (new), `forms/create-purchase-order-form.tsx`
- `apps/mobile/src/features/vendor-bill-module/lib/vendor-bill-draft.ts` (new), `lib/__tests__/vendor-bill-draft.test.ts` (new), `forms/create-vendor-bill-form.tsx`
- `apps/mobile/src/features/vendor-payment-module/lib/vendor-payment-draft.ts` (new), `lib/__tests__/vendor-payment-draft.test.ts` (new), `forms/record-vendor-payment-form.tsx`
- `apps/mobile/src/features/purchase-return-module/lib/purchase-return-draft.ts` (new), `lib/__tests__/purchase-return-draft.test.ts` (new), `forms/create-purchase-return-form.tsx`
- `apps/mobile/src/features/accounting-module/lib/journal-draft.ts`, `lib/account-draft.ts`, `forms/journal-create-form.tsx`, `forms/journal-create-container.tsx`, `forms/account-create-form.tsx`, `forms/account-create-container.tsx`, `details/journal-detail-view.tsx`, `details/journal-detail-container.tsx`, `__tests__/forms.test.ts`
- `apps/mobile/src/features/item-module/forms/create-item.tsx`
- `apps/mobile/src/features/inventory-adjustment-module/forms/create-inventory-adjustment.tsx`, `forms/create-inventory-adjustment-form.tsx` (date keyboard)
- `apps/mobile/src/features/inventory-transfer-module/forms/create-inventory-transfer.tsx`, `forms/create-inventory-transfer-form.tsx` (date keyboard)

## Verification
- `tsc --noEmit` (2026-12-01 14:17): 3 errors, all in parallel agent's `src/i18n/__tests__/keys-resolve.test.ts` (`node:fs`/`node:path`/`node:url` types); zero errors in any touched file; dashboard `home.test.ts` error gone.
- Full vitest run (2026-12-01 14:17, `EXPO_PUBLIC_API_URL=http://localhost:3000/api`): 378/379 pass, 52 files (51 passed, 1 failed). The single failure is the parallel agent's `keys-resolve` harness on the 4 new `accounting:journalDetail.*Confirm*` keys (locale files out of scope; English fallbacks render correctly).
- Per-module runs all green: PO 23/23, VB+VP 21/21, PR 14/14, accounting 40/40, ApiError 6/6, api-errors 7/7, selector-search 4/4, party-lib 9/9, sales-order build-payload 7/7, customer-payment 10/10.

## Next steps
- Coordinator pushes; locale owner adds the 4 `accounting:journalDetail.*Confirm*` keys (en+ar) so the keys-resolve harness goes green; i18n agent fixes the `node:*` tsc types in `keys-resolve.test.ts` (or the tsconfig).
