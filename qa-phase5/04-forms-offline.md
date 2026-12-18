# Phase 5 QA — Forms + Offline Behaviour Audit

**Scope:** `apps/mobile/src` (mobile redesign, Phases 3–4 forms and features).
**Method:** read-only code audit. No code changed, nothing pushed. All findings are
grounded in the code as read on 2026-12-01; line references are to the files as
they stood at audit time.
**Auditor:** forms + offline-behaviour auditor (Phase 5 QA).

## Headline findings

1. **The sync engine is never triggered.** `drainOutbox()`, `drainAndPromote()`,
   `promotePendingCaptures()`, `pullOrBootstrap()` and `bootstrapDevice()` have
   **zero callers** outside `lib/sync/` itself. No app-start sync, no background
   sync, no "Sync now" button, and the More screen's SyncStatusView retry only
   re-reads outbox counts. The two offline write paths (sales-order DRAFT,
   customer-payment capture) enqueue into an outbox that nothing ever drains.
   Offline-created work sits on the phone indefinitely.
2. **No UI reads local SQLite.** `getDb()` is used only by `lib/db/outbox.ts`,
   `lib/sync/checkpoint.ts` and `lib/sync/attachments.ts`. Every list and detail
   screen reads through `apiClient` (online only). The checkpoint pull populates
   local tables that nothing displays, so **offline the app has no readable
   data at all** — not even the reference data the offline forms need.
3. **The server's error reason is discarded at the transport layer.**
   `api/client.ts` `handleResponse()` throws `ApiError(method, path, status)`
   **without reading the response body**, so no form anywhere can show the
   server's error code or message. Every container maps status → generic copy
   (403 permission, 422 validation, else "something went wrong"). Two
   containers (journal, account) leak the technical string
   `POST /… failed with 422` to the user via `error.message`.
4. **Only 3 of 11 forms show per-field validation errors.** Item, adjustment and
   transfer run the contracts Zod schema with `safeParse` and map issues onto
   fields. Every other form collapses all validation into one form-level string.
   The party form can fail **silently**: a schema failure on any field other
   than displayName/email sets an error on a key the view never renders.
5. **No money/stock "new balance" violation found, and no edit affordance exists
   on any posted record** — there are no edit routes or edit forms anywhere in
   the app. Two conditional money-safety risks remain (see §4): the online
   customer-payment create has no idempotency key, and journal Post/Reverse
   have no confirmation.
6. **The `Selector` has no search.** It is a plain scrolling bottom sheet.
   Only the sales-order and customer-payment forms add a separate `SearchBar`
   above the picker; the other nine forms present unfiltered, sometimes
   first-50-capped lists with no way to find a record.

---

## 1. Per-form audit table

Legend: **PF** = per-field errors from contracts Zod schema · **KB** = keyboard
types · **SEL** = searchable selector · **STK** = sticky bottom action ·
**DRF** = save-as-draft · **CNF** = confirmation before destructive/irreversible ·
**FB** = success/error feedback after submit.

| Form (file) | PF | KB | SEL | STK | DRF | CNF | FB | Worst gaps |
|---|---|---|---|---|---|---|---|---|
| Item create — `features/item-module/forms/create-item-form.tsx` + `create-item.tsx` | ✅ Zod `safeParse`, issues mapped per field incl. `root` fallback | ✅ decimal-pad on prices/reorder; text fields default (fine) | ❌ Category/unit `Selector`s, no search; options capped at 50 (`unit-options?limit=50`) | ✅ sticky bottom button | n/a (no draft concept) | n/a (create only) | ⚠️ Error: form-level `errorMessage` only; 422 → generic "Some fields are not valid" even though the server named the field; success = `router.back()` with no confirmation message | Server 422 reason lost (§3); no success feedback |
| Customer (party) create — `features/party-module/forms/create-party-form.tsx`, `lib/party.ts` | ⚠️ Hand-rolled pre-checks for displayName/email only; `CreatePartySchema.safeParse` runs but only the **first** issue is returned, and the view renders `errors.displayName` / `errors.email` only | ✅ url / email-address / phone-pad | ❌ Party-type/salutation `Selector`s, no search (short lists, low impact) | ❌ Submit/cancel are inline in the scroll, not sticky | n/a | n/a | ❌ **Silent failure**: a schema failure on any field other than displayName/email (e.g. website, taxNumber, roles) sets `errors[field]` on a key the view never renders — nothing is shown at all. Server error always generic `unknownError` | Silent validation failure; no sticky action; no per-field errors beyond two fields |
| Sales order create — `features/sales-order-module/forms/create-sales-order-form.tsx`, `lib/build-payload.ts` | ❌ `buildSalesOrderPayload` returns a single message code (`no-lines` / `invalid-money` / `invalid-rate` / `rate-conflict`); one form-level `submitError`, no field is ever highlighted | ✅ decimal-pad qty/price/discount/tax; numbers-and-punctuation dates | ✅ `SearchBar` above customer + item selectors (the only form besides customer-payment with search) | ❌ Submit/cancel inline in scroll | ✅ Creates DRAFT via outbox (draft is the only mode) | ❌ Line-remove has no confirm | ⚠️ Enqueue failure → generic `unknownError`; success = `router.back()`, no message; **offline-created draft is invisible in the list** (list is server-only; TODO.md lists this as pending) | No per-field errors; no sticky action; offline draft invisible; outbox never drains (§2) |
| Customer payment — `features/customer-payment-module/forms/record-payment-form.tsx` | ❌ Single `submitError` (`no-invoice` / `amount-invalid` / generic); amount field never shows its own error | ✅ decimal-pad amount; numbers-and-punctuation date | ✅ `SearchBar` above customer selector; invoice selector unsearched but scoped to one customer | ❌ Submit/cancel inline in scroll | ❌ **No draft-only option**: online path creates DRAFT then immediately posts it in the same tap; offline path captures pending | ❌ **No confirmation before posting money** — one tap creates + posts (books the ledger) | ✅ Best in app: pending-capture outcome card shows 72h expiry; but any `ApiError` (incl. 422/403) → generic `unknownError` | No confirm before posting; no draft option; no per-field errors; **online create has no `Idempotency-Key`** — a response lost after server commit is classified as "transport failure" and enqueues a capture → double-pay risk (§4) |
| Purchase order create — `features/purchase-order-module/forms/create-purchase-order-form.tsx` | ❌ Manual checks, no contracts schema (`CreatePurchaseOrderSchema` never called); one `fieldError` string for the whole form | ✅ decimal-pad qty/price/tax; numbers-and-punctuation dates | ❌ Vendor/item/location selectors, **no search at all**; vendor options capped at first 50 (`vendor-api.ts:93 limit=50`) | ❌ Submit inline in scroll | ✅ Creates DRAFT; confirm is never done from phone (correct) | ❌ Line-delete has no confirm | ❌ Server error always generic `unknownError`; success = `onSuccess` navigation only | No schema validation; no search; no per-field errors; no sticky action |
| Vendor bill (from receipt) — `features/vendor-bill-module/forms/create-vendor-bill-form.tsx` | ❌ Manual checks only (vendor/receipt present, date valid); one `fieldError`; no contracts schema call | ✅ numbers-and-punctuation dates | ❌ Vendor/order/receipt selectors, no search | ❌ Submit inline in scroll | ✅ Creates DRAFT; posting never from phone (correct) | n/a | ❌ Server error always generic `unknownError` | No schema validation; no search; no per-field errors |
| Vendor payment — `features/vendor-payment-module/forms/record-vendor-payment-form.tsx` | ❌ Manual checks only; one `fieldError`; no contracts schema call | ✅ decimal-pad amount; numbers-and-punctuation date | ❌ Vendor/bill selectors, no search; bill picker capped by first page of bills | ❌ Submit inline in scroll | ✅ Creates DRAFT only — posting is a separate server action never called from phone (correct, safest money form) | ❌ Allocation-delete has no confirm | ❌ Server error always generic `unknownError` | No schema validation; no search; no per-field errors |
| Journal entry create — `features/accounting-module/forms/journal-create-form.tsx` + `journal-create-container.tsx` | ❌ Single `formError` code (`minLines` / `selectAccount` / `invalidAmount` / `unbalanced`); no field is ever highlighted, not even the offending line | ⚠️ decimal-pad on debit/credit ✅, but **date input has no `keyboardType`** (plain text keyboard for `YYYY-MM-DD`) | ❌ Account `Selector`, no search (full chart in one page) | ❌ Submit/cancel inline (`flex-row`), not sticky | ✅ Creates DRAFT; posting is a separate detail-screen action (correct) | n/a (create) | ❌ **Leaks technical string**: container `onError` shows `error.message` = `POST /… failed with 422` to the user | Error leak; no per-field/line errors; date keyboard; no search |
| Account create — `features/accounting-module/forms/account-create-form.tsx` + `account-create-container.tsx` | ❌ `CreateAccountSchema.safeParse` runs (`lib/account-draft.ts`) but only the **first issue message** is shown as one form-level string; no field highlighted | ❌ **No `keyboardType` anywhere** in the form | ❌ Type/parent `Selector`s, no search | ❌ Submit/cancel inline (`flex-row`), not sticky | n/a | n/a | ❌ Same `error.message` leak as journal (`POST /… failed with 422`) | First-issue-only errors; error leak; no keyboard types |
| Inventory adjustment create — `features/inventory-adjustment-module/forms/create-inventory-adjustment-form.tsx` + `create-inventory-adjustment.tsx`, line fields in `adjustment-line-fields.tsx` | ✅ **Best in app**: RHF + `validateCreateAdjustment` (contracts schema), issues mapped per field incl. `lines.N.*`; plus client-side direction/no-difference checks on the line before submit | ✅ decimal-pad counted qty/cost; **date input has no `keyboardType`** | ❌ Warehouse/reason/item/location/unit `Selector`s, no search | ✅ sticky bottom button | ✅ Creates DRAFT (`saveDraftLabel`); confirm is a separate, dialog-gated detail action | ✅ Detail confirm/cancel use `Dialog` | ⚠️ Server 422 → generic validation copy; success = navigation only | Date keyboard; no search; batch-tracked items rejected client-side (documented, see §2) |
| Inventory transfer create — `features/inventory-transfer-module/forms/create-inventory-transfer-form.tsx` + `create-inventory-transfer.tsx`, line fields in `transfer-line-fields.tsx` | ✅ RHF + `validateCreateTransfer` (contracts schema), per-field incl. `lines.N.*`; same-location check on the line before submit | ✅ decimal-pad quantity; **date input has no `keyboardType`** | ❌ Warehouse/item/location `Selector`s, no search | ✅ sticky bottom button | ✅ Creates DRAFT (`saveDraftLabel`); confirm/reverse/cancel are dialog-gated detail actions | ✅ Detail actions use `Dialog` | ⚠️ Server 422 → generic validation copy | Date keyboard; no search; batch-tracked items rejected client-side (documented) |
| Purchase return create — `features/purchase-return-module/forms/create-purchase-return-form.tsx` | ❌ Manual checks only (date, reason, qty ≤ cap); one `fieldError`; no contracts schema call; per-line qty errors are not shown on the line | ✅ decimal-pad qty; numbers-and-punctuation date | ❌ `against` (billed/unbilled) `Selector`, no search (2 options, low impact) | ❌ Submit inline in scroll | ✅ Creates DRAFT; posting never from phone (correct); cost is never typed — server decides at post (correct) | n/a | ❌ Server error always generic `unknownError` | No schema validation; no per-line errors |

### Cross-form notes

- **Sticky bottom action: only 3 of 11 forms have it** (item, adjustment,
  transfer). All `Screen`-based forms (party, sales order, customer payment,
  purchase order, vendor bill, vendor payment, purchase return) put the submit
  button inline at the bottom of the scroll view — on a long form the user must
  scroll to the end to submit, and the button scrolls away.
- **Success feedback: no toast exists anywhere in the app** (no toast
  component, no `Alert.alert` success). Every create form's success path is
  `onSuccess` → the route calls `router.back()` (e.g.
  `app/organization/[orgId]/sales-orders/create.tsx:11`,
  `app/organization/[orgId]/items/create.tsx:8`). The user gets navigation, not
  confirmation. Only the customer-payment form shows an in-form outcome
  (pending-capture card with 72h expiry).
- **Confirmation before destructive/irreversible actions:** present only on
  adjustment/transfer detail screens (confirm/cancel/reverse behind `Dialog`).
  Missing everywhere else: journal **Post** and **Reverse** fire the mutation
  directly from the button (`journal-detail-container.tsx:252–275`, no dialog);
  customer-payment **posts money** with no confirm; line/allocation remove
  buttons in sales order, purchase order and vendor payment delete with no
  confirm (low severity — local draft only — but inconsistent).
- **Searchable selectors:** the `Selector` component itself
  (`design-system/selector.tsx`) is a plain scrolling bottom sheet with **no
  search input**. Sales order and customer payment work around it with a
  separate `SearchBar` above the picker. The other nine forms have no
  workaround, and several option hooks cap at the first 50 records
  (`vendor-api.ts:93 limit=50`, `item-api.ts:233,276 limit=50`), so a vendor /
  item / unit beyond the first page is unreachable from those forms.
- **Keyboard types, minor gaps:** date inputs in journal, account (none at
  all), adjustment and transfer forms lack `keyboardType="numbers-and-punctuation"`
  (purchase order, vendor bill, vendor payment, customer payment and purchase
  return all have it — inconsistent). Item form text fields correctly use the
  default keyboard.
- **Validation architecture split:** item / party / adjustment / transfer /
  account run the contracts Zod schema client-side; sales order runs the
  contracts schema only indirectly through `buildSalesOrderPayload` (single
  error code out); purchase order, vendor bill, vendor payment, purchase
  return and customer payment do **not** call their contracts create schema at
  all — they hand-roll checks, so a server 422 is the first time many rule
  violations are caught, and then it surfaces as a generic message.

## 2. Offline-behaviour audit

### 2.1 What actually enqueues (from code, not comments)

Only **two** enqueue call sites exist in the entire app
(`grep enqueueWithLocalRecord`):

| Mutation | Enqueue site | Local write |
|---|---|---|
| `sales_order` create (DRAFT) | `features/sales-order-module/lib/sales-order-sync.ts` → `enqueueSalesOrderCreate`, used by `forms/create-sales-order-form.tsx:572` | Local draft row + outbox entry in one local Drizzle transaction (`enqueueWithLocalRecord`) |
| `customer_payment` capture (pending, 72h expiry) | `features/customer-payment-module/lib/payment-sync.ts` → `enqueuePaymentCapture`, used by `forms/record-payment-form.tsx:514` | Local capture row + outbox entry in one local transaction; **only on transport failure** — a server 4xx/5xx never falls back to a capture (correct anti-double-pay guard) |

`sales_invoice` and `stock_movement` are in `SYNC_WRITABLE_ENTITIES`
(`packages/contracts/src/sync/constants.ts:35`) but have **no mobile enqueue
path at all**: there is no POS sale screen, no offline invoice capture UI, and
no stock-movement create UI. The POS capture story (pending invoice + pending
payment + stock movement) exists as helpers in `lib/sync/pos.ts` and as
checkpoint-pull mapping in `lib/sync/checkpoint.ts`, but nothing calls it from
a feature.

### 2.2 The drain / pull / promote pipeline is never triggered — CONTRADICTION

| Function | Defined in | Callers in `app/` or `features/` |
|---|---|---|
| `drainOutbox()` | `lib/sync/mutations.ts` | **None** (only `lib/sync/promotion.ts:143` inside `drainAndPromote`) |
| `drainAndPromote()` | `lib/sync/promotion.ts:139` | **None** |
| `promotePendingCaptures()` | `lib/sync/promotion.ts:52` | **None** |
| `pullOrBootstrap()` / `bootstrapDevice()` | `lib/sync/promotion.ts:159,200` | **None** |
| `recoverStalePromotions()` | `lib/sync/promotion.ts:123` | **None** |

There is no app-start sync, no NetInfo-triggered sync, no background sync and
no "Sync now" button. The More screen's `SyncStatusView` retry
(`features/more-module/more-screen.tsx`, `onRetrySyncCounts`) only refetches
outbox **counts**. Consequence: a sales order created offline or a payment
captured offline stays `pending` in the outbox forever; its 72h payment
expiry can pass without the phone ever attempting a send. This contradicts
the documented behaviour in `features/sales-order-module/TODO.md` and
`features/customer-payment-module/TODO.md`, which describe the outbox as
draining on reconnect, and the AGENTS.md rule "Push before pull. Checkpoint
advances only after a pull is durably applied" — neither push nor pull ever
runs.

### 2.3 Nothing reads offline — CONTRADICTION with the offline-read story

`getDb()` is used only by `lib/db/outbox.ts`, `lib/sync/checkpoint.ts` and
`lib/sync/attachments.ts`. **No feature list, detail or form reads local
SQLite.** Every read goes through `apiClient` (online only). So:

- Offline, every list/detail shows its online error state; there is no
  cached read of items, parties, invoices, stock or anything else, even
  though `checkpoint.ts` maps pull changes for `item`, `party`,
  `sales_order`, `sales_invoice`, `customer_payment`, `stock_movement`
  into local tables. The pull that would fill those tables never runs
  (§2.2), and even if it did, no UI would display the rows.
- The offline write paths are only usable if their option data was loaded
  while online: the sales-order form blocks entirely on the number preview
  (`preview.isError` → full-screen `ErrorState`), and the customer-payment
  form's customer/invoice selectors silently render empty offline (no error
  shown for a failed options query). A cold start offline cannot create
  even a sales order.
- The sales-order TODO.md already records the consequence: the offline-created
  draft is invisible in the list (list is server-only, local draft has no
  number yet) — pending, not fixed.

### 2.4 Sign-out guard — wired, with a caveat

`getSignOutWarning()` (`lib/sync/signout.ts`) is correctly wired in
`features/more-module/more-screen.tsx:255`: pending outbox → blocking
`Dialog` with the warning, sign-out only on confirm; no pending writes →
sign-out at once. Caveat, stated in the file's own header comment: **no
token-clearing exists in the app yet (auth is scaffold), so until the route
wires it the row can only warn, never sign out** — the guard's `onSignOut`
callback is the route's job and is not implemented. The guard is therefore
correct but currently guards a sign-out that does not happen.

### 2.5 Offline-behaviour matrix (code vs documented)

"Documented" = the module's `TODO.md` (and feature header comments where the
TODO is silent). "Code" = what the code actually does.

| Feature | Works offline (code) | Queued in outbox (code) | Read-only offline (code) | Documented offline claim | Verdict |
|---|---|---|---|---|---|
| Sales order create | ✅ enqueue DRAFT (if option data was loaded online) | ✅ `sales_order` create | — | "DRAFT via the sync outbox; server replays it" (TODO + form header) | ⚠️ **Contradicted in practice**: enqueue works, but nothing ever drains the outbox (§2.2), and the draft is invisible in the list until replay (TODO pending item) |
| Customer payment record | ✅ capture pending (transport-failure only, 72h expiry) | ✅ `customer_payment` capture | — | "online create+post, offline capture fallback on transport failure only" (TODO) + promotion limit: capture only promotes against a sync-created invoice (`resolveServerId` reads `change_log`) | ⚠️ **Contradicted in practice**: capture enqueues but nothing drains/promotes it; and the promotion limit means a capture against an ordinary posted invoice fails promotion with `SYNC_ENTITY_NOT_FOUND` — the common case (paying a normal online invoice while offline) can never complete offline |
| Item create | ❌ online-only, fails visibly | ❌ | ❌ (list is online-only) | "online-only … fails visibly offline" (TODO) | ✅ Matches |
| Customer/vendor (party) create | ❌ online-only, fails visibly, values kept | ❌ (comment: server would reject with `SYNC_ENTITY_NOT_WRITABLE`) | ❌ | "online-only … offline create is impossible" (TODO) | ✅ Matches |
| Purchase order create | ❌ online-only | ❌ | ❌ | "needs connectivity … Created orders are DRAFT; confirming is never done from the phone" (TODO) | ✅ Matches |
| Vendor bill create | ❌ online-only | ❌ | ❌ | "posts online … needs connectivity … DRAFT; posting never from phone" (TODO) | ✅ Matches |
| Vendor payment record | ❌ online-only | ❌ (explicit: no offline capture path, unlike customer payments) | ❌ | "NOT in `SYNC_WRITABLE_ENTITIES` … no offline capture path at all" (TODO) | ✅ Matches (asymmetric with customer payment by design) |
| Purchase return create | ❌ online-only | ❌ | ❌ | "posts online … needs connectivity … DRAFT; posting never from phone" (TODO) | ✅ Matches |
| Inventory adjustment create | ❌ online-only | ❌ ("would need a new sync entity + server replay") | ❌ | "create/confirm/cancel are online-only … fail visibly offline" (TODO) | ✅ Matches |
| Inventory transfer create | ❌ online-only | ❌ | ❌ | "online-only … fail visibly offline" (TODO) | ✅ Matches |
| Journal entry create | ❌ online-only, form says so (`onlineOnlyNote`) | ❌ | ❌ | "journal entries are not a sync-writable entity" (form + container headers) | ✅ Matches |
| Account create | ❌ online-only, form says so (`onlineOnlyNote`) | ❌ | ❌ | "accounts are not a sync-writable entity" (form header) | ✅ Matches |
| Sales invoice list/detail | ❌ online-only reads | — (no create UI) | ❌ nothing readable offline | "no invoice create on the phone … invoices are created from posted deliveries online, or captured offline via the POS capture path" (TODO) | ⚠️ **Contradicted**: the "captured offline via the POS capture path" half has no UI — no POS screen, no `sales_invoice` enqueue site. The offline capture path does not exist in the app |
| Sales delivery list/detail | ❌ online-only reads | ❌ | ❌ | "Delivery is NOT sync-writable … online reads only. No offline create." (TODO) | ✅ Matches |
| Purchase receipt list/detail | ❌ online-only reads; no create UI | ❌ | ❌ | "Create receipt on mobile — NOT built … needs the offline capture story" (TODO, pending) | ✅ Matches (explicitly deferred) |
| Warehouse list/detail | ❌ online-only reads; no create/edit UI | ❌ | ❌ | **NO documented offline behaviour at all** — `TODO.md` never mentions offline/sync | ⚠️ Undocumented |
| Stock movement list | ❌ online-only reads | ❌ (no create UI) | ❌ | **NO documented offline behaviour at all** — `TODO.md` never mentions offline/sync (despite `stock_movement` being in `SYNC_WRITABLE_ENTITIES` and `checkpoint.ts` mapping it) | ⚠️ Undocumented; and the writable-entity claim has no writer |
| Dashboard / More / notifications | ❌ online-only | ❌ | ❌ | Not in scope of this audit's module TODOs | — |

**Features with NO documented offline behaviour:** warehouse-module and
stock-movement-module (their TODO.md files never mention offline/sync).
Accounting-module has no TODO.md at all in `features/accounting-module/`
— its offline behaviour is documented only in code comments (journal/account
headers), not in a TODO/SPEC.

**Features whose code contradicts their documented offline claim:**

1. **Sales order** — documented as "DRAFT via the sync outbox, server replays
   it"; in code the enqueue works but no drain ever runs, so the replay never
   happens; the draft is also invisible in the list (acknowledged pending
   TODO item).
2. **Customer payment** — documented as offline capture with promotion; in
   code the capture enqueues but no drain/promote ever runs, so the pending
   payment can expire un-sent; additionally the documented promotion limit
   (only sync-created invoices) means the everyday case fails at promotion
   with `SYNC_ENTITY_NOT_FOUND`.
3. **Sales invoice** — TODO claims invoices can be "captured offline via the
   POS capture path"; no POS capture UI or `sales_invoice` enqueue exists.

### 2.6 What the server rejects on replay (from contracts + client code)

- Reference-entity mutations (`item`, `party`, …) → `SYNC_ENTITY_NOT_WRITABLE`
  (server rejects; client never sends them).
- Payment capture against an invoice that did not go through sync →
  `SYNC_ENTITY_NOT_FOUND` at promotion (customer-payment form header + TODO).
- Expired (72h) pending payment → never sent; marked failed locally with
  `SYNC_PAYMENT_EXPIRED` (`lib/sync/mutations.ts`, drain path — which never
  runs, see §2.2, so an expired capture currently sits `pending` forever
  instead of being marked failed).
- Sales-order replay: server re-validates and recomputes totals; stock
  availability at replay is **NOT** re-validated in Phase 1 (per MEMORY.md
  Phase 1 notes — carried forward, not re-verified here).
- Outbox drain stops the whole flush on the first conflict/failed entry
  (`mutations.ts`), so one bad entry blocks later entries — by design, but
  with no drain trigger and no UI to retry a failed entry except the
  counts-only retry in More, a failed entry is a dead end for the user.

## 3. Error-mapping audit

### 3.1 Root cause: the transport layer discards the server's reason

`api/client.ts:33–62`:

```ts
export class ApiError extends Error {
  status: number;
  constructor(method, path, status) {
    super(`${method} ${path} failed with ${status}`); // <-- body never read
    this.status = status;
  }
}
async function handleResponse(method, path, response) {
  if (!response.ok) throw new ApiError(method, path, response.status);
  return response.json();
}
```

The server returns a `Result` error with a code (`errorMap` / `handleResult`
per repo AGENTS.md) and a localised message, but `handleResponse` throws
before reading the body. **No container in the app can show the server's
reason, because it never reaches the app.** Every form maps status codes to
static copy:

| Container | 403 | 422 | Other / offline | Server reason shown? |
|---|---|---|---|---|
| Item (`create-item.tsx:36–47`) | permission copy | generic validation copy | generic copy | ❌ Never |
| Party (`create-party-form.tsx`, `onError`) | — | — | generic `unknownError` always | ❌ Never |
| Sales order (`create-sales-order-form.tsx:572`) | — | — | generic `unknownError` on enqueue failure | ❌ Never |
| Customer payment (`record-payment-form.tsx`) | generic | generic | generic; transport vs server distinguished only by `instanceof ApiError` | ❌ Never — and a 4xx/5xx is shown as the same generic text as a network failure |
| Purchase order / vendor bill / vendor payment / purchase return | — | — | generic `unknownError` on `isError` | ❌ Never |
| Adjustment (`create-inventory-adjustment.tsx:55–68`) | permission copy | generic validation copy | generic copy | ❌ Never |
| Transfer (`create-inventory-transfer.tsx`, same pattern) | permission copy | generic validation copy | generic copy | ❌ Never |
| Journal / Account containers | — | — | **`error.message` = `POST /… failed with 422`** shown verbatim | ❌ Worse than generic: leaks a technical string |
| Detail actions (journal post/reverse, adjustment confirm/cancel) | — | — | `error.message` or generic copy | ❌ Never the server reason |

Sampled error paths all behave the same way: a server 422 naming the exact
field (e.g. `CUSTOMER_PAYMENT_AMOUNT_EXCEEDS_OUTSTANDING`, an unbalanced
journal, a duplicate SKU) is rendered as "Something went wrong. Please try
again." The user cannot tell a permission problem from a validation problem
from a duplicate from a closed fiscal period. This directly contradicts
`apps/mobile/AGENTS.md` rule 3: "Mobile maps errors the same way web does,
and shows the server reason — never a silent revert."

### 3.2 Secondary error-mapping defects

- **Party form silent failure** (§1): schema failure on a non-displayName/
  non-email field sets an error on a key the view never renders.
- **Customer-payment misclassification risk:** the offline-capture fallback
  keys off `error instanceof ApiError`. Any non-`ApiError` throw from the
  online path — including `response.json()` throwing on a malformed body —
  is treated as "the create never reached the server". Combined with the
  missing idempotency key (§4), a lost response after a server-side commit
  enqueues a capture for a payment that already exists as a DRAFT online.
- **Offline option-load failures are silent in most forms:** only the
  sales-order form surfaces a failed options load (`preview.isError` →
  `ErrorState`). Customer payment, purchase order, vendor bill and the rest
  render empty selectors with no explanation when offline.

## 4. Money / stock safety spot-check

### 4.1 No "new balance" / absolute-stock sends — PASS

Grepped all Phase 3–4 forms and sync code for balance/stock writes. Every
money/stock write is an append-only operation or a server-computed value:

- Sales order / purchase order lines: quantities + unit prices; server
  recomputes totals.
- Customer / vendor payment: allocation amounts (minor-unit strings) capped
  at outstanding; server derives the payment total and books the ledger.
- Adjustment: `countedQuantity` + `snapshotToken` — an absolute *count*, not
  a balance; the server derives the delta from the snapshot, and the token
  guards staleness. By design, not a violation.
- Transfer: `quantity` movement between locations.
- Purchase return: quantity per receipt line, capped at the server-provided
  returnable quantity; cost is never typed.
- Journal: debit/credit lines; server posts.
- No form sends `newBalance`, `newStock`, `onHand` or any absolute balance
  to the server. The one place `onHand` appears is a read-only display
  (`item-details.tsx:60`).

### 4.2 Posted records immutable in the UI — PASS (trivially)

There are **no edit routes and no edit forms anywhere in the app** (no
`onEdit`, no edit screen under `app/`). Detail screens expose only
status-gated actions: journal Post (DRAFT only) / Reverse (POSTED only,
creates a reversing entry — correct), adjustment/transfer Confirm/Cancel
(DRAFT only, dialog-gated), sales-invoice "Record payment" (POSTED with
outstanding > 0 only). No posted invoice, payment, journal entry,
adjustment or transfer can be edited from the phone.

### 4.3 Conditional money-safety risks (not outright violations)

1. **Customer-payment online create has no idempotency key**
   (`features/customer-payment-module/customer-payment-api.ts:164–174`:
   plain `apiClient.post`, no `Idempotency-Key` header; contrast
   `api/sync.ts:23–35` where sync mutations carry one). If the response is
   lost after the server created the DRAFT, the form treats it as a
   transport failure and enqueues an offline capture for the same payment.
   On drain, the server would see a DRAFT + a capture for the same invoice
   and amount. Severity: **high if the drain ever runs**; currently masked
   by the fact that nothing drains (§2.2).
2. **Journal Post / Reverse have no confirmation**
   (`journal-detail-container.tsx:252–275` → `journal-detail-view.tsx:148–166`).
   Posting books the ledger; reversing creates a reversing entry. Both fire
   on a single tap with no dialog, unlike adjustment/transfer confirm/cancel
   which are dialog-gated. Severity: medium.
3. **Customer payment posts money with no confirmation** (one tap =
   create DRAFT + post; books the ledger). Severity: medium.
4. **Adjustment/transfer reject batch-tracked items client-side**
   (`create-inventory-adjustment-form.tsx`, `create-inventory-transfer-form.tsx`:
   `batchNotSupportedLabel`). This is documented and safe (fail-closed), but
   it means batch-tracked stock — which per repo AGENTS.md is *all*
   inventory-tracked items — cannot be adjusted or transferred from the
   phone at all. Flagged as a coverage gap, not a safety violation.

## 5. Fix list, ordered by severity

### P0 — offline sync is non-functional as shipped

1. **Wire a drain trigger.** Nothing calls `drainOutbox()` /
   `drainAndPromote()`. Add an app-start + NetInfo-reconnect trigger and a
   manual "Sync now" action (the More screen's retry currently only refetches
   counts). Until this exists, the two offline write paths are write-only
   traps: work is captured locally and never leaves the phone, and pending
   payments can expire un-sent.
2. **Wire a pull trigger** (`pullOrBootstrap()`), and **make lists read local
   SQLite** (or document that offline reads are out of scope). Today the
   checkpoint pull never runs and no UI reads the local tables, so offline
   the app has no readable data — contradicting the offline-first premise
   and the AGENTS.md rule that local SQLite is the UI source of truth.
3. **Surface the offline-created sales-order draft in the list**
   (already a pending TODO item in `sales-order-module/TODO.md`) — otherwise
   the user creates an order offline and it vanishes until replay.

### P1 — error handling hides the server's reason everywhere

4. **Fix `api/client.ts`:** read the error body in `handleResponse` and put
   the server's error code/message on `ApiError` (code + localised message),
   then map codes to contract locale strings in containers — the way web
   does. This single fix unblocks per-form server-reason display in all 11
   forms.
5. **Stop leaking `error.message` in journal/account containers** — replace
   with the generic copy (or the server reason once #4 lands). Users
   currently see `POST /… failed with 422`.
6. **Fix the party form silent failure:** render errors for every field the
   schema can fail on (or at least fall back to the form-level alert when
   the failing field has no inline slot). Today some validation failures
   show nothing at all.
7. **Add an `Idempotency-Key` to the online customer-payment create**
   (client-generated UUID, sent on create; server dedupes), and narrow the
   offline-capture fallback so only genuine transport failures (not JSON
   parse errors) trigger it. Otherwise a lost response double-pays once
   the drain is wired (#1).

### P1 — confirmations before irreversible actions

8. **Add a confirmation dialog to journal Post and Reverse** (same `Dialog`
   pattern as adjustment/transfer detail screens).
9. **Add a confirmation step to customer-payment submit** (show amount +
   invoice + method, confirm to post), and a draft-only save option to match
   the web dialog and the vendor-payment form (which correctly creates
   DRAFT only).

### P2 — form quality (per-field errors, sticky actions, search)

10. **Per-field errors for the seven single-error-string forms** (sales order,
    customer payment, purchase order, vendor bill, vendor payment, purchase
    return, journal, account): run the contracts schema and map issues onto
    fields like item/adjustment/transfer already do. Purchase order, vendor
    bill, vendor payment, purchase return and customer payment do not call
    their contracts create schema at all — start there.
11. **Make `Selector` searchable** (in-sheet search input in
    `design-system/selector.tsx`), or keep the `SearchBar`-above-picker
    pattern and apply it to purchase order, vendor bill, vendor payment,
    item, journal and account forms. Also lift or paginate the first-50
    option caps (vendor, item, unit) so records beyond the first page are
    reachable.
12. **Sticky bottom action area** for the eight `Screen`-based forms (party,
    sales order, customer payment, purchase order, vendor bill, vendor
    payment, purchase return, journal, account) — item/adjustment/transfer
    already have it.
13. **Success feedback:** add a toast/confirmation on successful create
    (all forms currently just navigate back). At minimum the customer-payment
    posted outcome should show the payment number, as the pending outcome
    already shows its expiry.
14. **Keyboard types:** add `numbers-and-punctuation` to date inputs in
    journal, adjustment and transfer forms; add `keyboardType` coverage to
    the account form (none at all today).
15. **Confirm before removing a line/allocation** in sales order, purchase
    order and vendor payment forms (local-draft only, low severity, but
    inconsistent with the dialog-gated detail actions).
16. **Show an error when option loads fail offline** in customer payment,
    purchase order, vendor bill and vendor payment forms (today selectors
    render empty with no explanation; only sales order surfaces it).

### P2 — documentation

17. **Document offline behaviour for warehouse-module and
    stock-movement-module** (TODO.md is silent on offline for both), and
    create the missing `features/accounting-module/TODO.md` (offline
    behaviour currently lives only in code comments).
18. **Correct the sales-invoice TODO:** either build the POS capture path
    (`sales_invoice` enqueue + UI) or remove the claim that invoices can be
    "captured offline via the POS capture path". Likewise, decide whether
    `stock_movement` stays in `SYNC_WRITABLE_ENTITIES` with no writer, and
    record the customer-payment promotion limit (`SYNC_ENTITY_NOT_FOUND`
    for ordinary posted invoices) as a known limitation in the feature
    TODO, not just in a code comment.
