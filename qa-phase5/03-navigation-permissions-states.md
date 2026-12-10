# Phase 5 QA — Navigation, Permissions & UI States

Auditor: navigation + permissions + UI-states (read-only). Date: 2026-12-01.
Working copy: `~/workspace/mobile-redesign/`, mobile app at `apps/mobile`.
Scope: `apps/mobile/src/app/` routes, tab shell, More launcher, Create sheet,
Home feed, sidebar gating, per-screen states, sign-out / org-switch safety.

Method: every `router.push/replace` target checked against the file tree;
every More module key checked against the contracts sidebar registry
(`packages/contracts/src/modules/registry.ts`, `packages/contracts/src/sidebar/constants.ts`)
and the server sidebar permission map; every feature list/detail/form scanned
for loading / empty / error+retry / success markers; sign-out and org-switch
paths read end to end. No code changed, nothing pushed.

---

## 1. Route-tree map

### Root stack (`src/app/_layout.tsx`)

Single `Stack` (`headerShown: false`) with four screens: `(auth)`, `(tabs)`,
`organization`, `notifications`. Root `src/app/index.tsx` redirects on session:
signed in → `/(tabs)`, else → `/(auth)/sign-in`.

### `(auth)/` (`src/app/(auth)/_layout.tsx` — Stack, header hidden)

| Route | File | Status |
|---|---|---|
| `/(auth)/sign-in` | `(auth)/sign-in.tsx` | **Scaffold only — title text, no form, no inputs, no submit** |
| `/(auth)/sign-up` | `(auth)/sign-up.tsx` | Scaffold only (12 lines, title only) |
| `/(auth)/forgot-password` | `(auth)/forgot-password.tsx` | Scaffold only (12 lines, title only) |

`useSession()` (`src/lib/auth/session.ts:17`) always returns `null`, so
`src/app/index.tsx` **always** redirects to sign-in, which has no way to sign
in. The app is a dead end on a fresh install until auth is wired. Known
scaffold status, but it makes every other navigation finding below
unreachable in a real build.

### `(tabs)/` (`src/app/(tabs)/_layout.tsx` — `Tabs`, header hidden)

| Tab | Route file | Renders |
|---|---|---|
| Home | `(tabs)/index.tsx` | `DashboardView` (real metrics, quick actions, activity feed) |
| Inventory | `(tabs)/items.tsx` | Real `ItemList`; no-org → `EmptyState` |
| Sales | `(tabs)/sales-orders.tsx` | Real `SalesOrderList`; no-org → `EmptyState` |
| Create | `(tabs)/create.tsx` | **Not a destination** — `Redirect href="/(tabs)"`; tab button opens the Create sheet |
| Purchases | `(tabs)/purchases.tsx` | Real `VendorBillList`; no-org → `EmptyState` |
| More | `(tabs)/more.tsx` | Real `MoreScreen` (launcher, org switcher, settings, sync, sign-out) |

All three list tabs render real lists, not stubs. The Create tab's custom
`tabBarButton` never focuses the `create` route (its `onPress` is
intentionally not called).

### `organization/[orgId]/` (`src/app/organization/[orgId]/_layout.tsx` — Stack)

Org home `organization/[orgId]/index.tsx` renders the same `DashboardView`
with the URL org id; org switch there does `router.replace({ pathname:
'/organization/[orgId]', params })` so the URL stays the source of truth.

| Route | File exists |
|---|---|
| `customers`, `customers/create`, `customers/[partyId]` | yes |
| `vendors`, `vendors/create`, `vendors/[vendorId]` | yes |
| `items`, `items/create`, `items/[itemId]` | yes |
| `warehouses`, `warehouses/[warehouseId]` | yes |
| `sales-orders`, `sales-orders/create`, `sales-orders/[orderId]`, `…/deliveries`, `…/deliveries/[deliveryId]` | yes |
| `sales-invoices`, `sales-invoices/[invoiceId]` (no create — by design, invoices come from a POSTED delivery) | yes |
| `customer-payments`, `customer-payments/record` (no `[paymentId]` detail — see §2) | yes |
| `purchase-orders`, `purchase-orders/create`, `purchase-orders/[orderId]`, `…/receipts`, `…/receipts/[receiptId]`, `…/receipts/[receiptId]/returns`, `…/returns/create`, `…/returns/[returnId]` | yes |
| `vendor-bills`, `vendor-bills/create`, `vendor-bills/[billId]` | yes |
| `vendor-payments`, `vendor-payments/record`, `vendor-payments/[paymentId]` | yes |
| `inventory-adjustments`, `inventory-adjustments/create`, `inventory-adjustments/[adjustmentId]` | yes |
| `inventory-transfers`, `inventory-transfers/create`, `inventory-transfers/[transferId]` | yes |
| `stock-movements` (list only) | yes |
| `accounting/accounts`, `accounting/accounts/create`, `accounting/accounts/[accountId]` | yes |
| `accounting/banking` | yes — **orphan, §2** |
| `accounting/journal-entries`, `accounting/journal-entries/create`, `accounting/journal-entries/[entryId]` | yes — **list is orphan, §2** |
| `accounting/reports` | yes — **orphan, §2** |

### Other root routes

| Route | File | Status |
|---|---|---|
| `/notifications` | `src/app/notifications.tsx` | Real screen; honestly reports no notifications backend exists (`EmptyState`, `user:notifications.unavailable`) |
| `+not-found` | `src/app/+not-found.tsx` | Renders `common:notFound` text (unstyled `View`/`Text`, no back action) |

---

## 2. Dead-link list

### Broken `router.push/replace` targets: **none**

Every navigation call in `src/app/` and `src/features/` (~50 `router.push` /
`router.replace` call sites, plus `href="/(tabs)"` and `href="/(auth)/sign-in"`)
resolves to a file that exists. The nested routes are reachable too:
sales-order detail → `…/deliveries/[deliveryId]`
(`app/organization/[orgId]/sales-orders/[orderId].tsx:18`), purchase-order
detail → `…/receipts/[receiptId]`, receipt detail → `…/returns/[returnId]`
and `…/returns/create`. Typed routes are on (`experiments.typedRoutes: true`
in `app.json`), so a bad href is also a type error.

### Dead-feeling taps (not broken links — targets that silently do nothing)

**A. More launcher: 14 of 30 sidebar modules render as tappable rows with no destination.**
`src/app/(tabs)/more.tsx` maps only 14 module keys to routes. Every other
sidebar option still renders as a `ListRow` with `onPress` — and `ListRow`
(`src/design-system/list-row.tsx:35`) draws a chevron whenever `onPress` is
given — so the row looks navigable and the tap does nothing.

Mapped (14): `item`, `salesOrder`, `customer`, `vendor`, `salesInvoice`,
`customerPayment`, `vendorBill`, `purchaseOrder`, `vendorPayment`,
`warehouse`, `inventoryAdjustment`, `inventoryTransfer`, `stockMovement`,
`accounting` (→ chart of accounts only).

Unmapped, shown with chevron, tap = no-op (14): `role`, `organizationUser`,
`organizationInvitation`, `lead`, `crmActivity`, `opportunity`,
`salesCreditNote`, `paymentTerm`, `itemCategory`, `unit`, `unitCollection`,
`assemblyCostType`, `billOfMaterials`, `assemblyOrder`.

(Modules with no sidebar entry at all — `purchaseReceipt`, `salesDelivery`,
`purchaseShipment`, `supplierCreditNote`, `purchaseReturn`,
`warehouseLocation`, `batch`, `sync`, `entitlement` — never appear in the
launcher, so they are not dead taps; they are reached from detail screens.)

**B. Activity feed: 3 of 6 row types are not openable — by design, and handled
correctly.** `activityDetailHref`
(`src/features/dashboard-module/lib/activity-feed.ts`) returns a real route
for `sales_invoice`, `vendor_bill`, `vendor_payment` and `null` for
`customer_payment` (no `customer-payments/[id]` detail route exists),
`purchase_receipt` and `sales_delivery` (detail is nested under its order and
the row carries no `orderId`). `DashboardView`
(`src/features/dashboard-module/index.tsx:689-696`) sets `openable` from that
function, and `ActivityFeedList` renders non-openable rows without a
`Pressable`, so there is no dead tap — but half the feed is inert, and a
customer-payment row looks identical to an openable one except for the
missing press behaviour. No tap target in the feed leads nowhere; the gap is
missing destinations, not broken links.

**C. Orphan routes: 3 real screens with no inbound link anywhere.**
`organization/[orgId]/accounting/banking/index.tsx`,
`organization/[orgId]/accounting/journal-entries/index.tsx`,
`organization/[orgId]/accounting/reports/index.tsx` exist and render, but no
`router.push`, More entry, or detail-screen callback points at them (the
More `accounting` row goes only to `accounting/accounts`). Reachable only by
deep link / typed URL. Journal-entry create *is* linked, but only from the
orphan journal list itself. The grouping comment
(`src/features/more-module/lib/grouping.ts:23-25`) says banking, journals and
reports are "inside" the single `accounting` sidebar option — but the app
never surfaces that nesting: there is no accounting hub screen.

---

## 3. Android back behaviour

- **No custom back handling anywhere.** Zero hits for `BackHandler`,
  `beforeRemove`, `useFocusEffect`, `isDirty`/`unsaved` in `src/app/` and
  `src/features/`. Behaviour is Expo Router's default, as the tab-layout
  comment states: back pops the stack inside a tab, then exits the app.
- **Tab state is preserved on switch.** No `unmountOnBlur` is set; Expo
  Router keeps tab screens mounted, so scroll position and form state
  survive a tab switch (layout comment, `src/app/(tabs)/_layout.tsx`).
- **Hardware back at a tab root exits the app.** Default behaviour; no
  confirmation, no "press again to exit". Acceptable, standard.
- **Form data is lost on back with no warning — verified gap.** No dirty
  check exists on any form screen. Filling in Create Item / Create Sales
  Order / Record Payment and pressing Android back (or the in-app back)
  discards the draft silently. `react-hook-form` state is available in
  every form (`form.formState`), so a `beforeRemove` guard is a small
  addition; it simply was never built.
- **Deep link to `(tabs)/create` is safe:** the route redirects home
  (`(tabs)/create.tsx`).

## 4. Deep-link handling

- **Scheme:** `avuny-books` (`apps/mobile/app.json`, `expo.scheme`). Expo
  Router generates linking from the file routes automatically — there is
  no custom `linking` config, no `getStateFromPath`, no `Linking`
  listener in the app.
- **Supported (by default file-route mapping):** `avuny-books://(tabs)`,
  `avuny-books://organization/<orgId>/…` for every route in §1,
  `avuny-books://notifications`, `avuny-books://(auth)/sign-in`, etc.
  Unknown paths land on `+not-found`.
- **Not supported:** no universal/app links — `app.json` has no
  `android.intentFilters` and no `ios.associatedDomains`, so
  `https://…` links do not open the app; only the `avuny-books://`
  scheme does. No link handling is tested, and no route validates its
  params beyond `useLocalSearchParams` typing (an org id in the URL is
  never trusted for authorisation — the server checks it against the
  JWT, per the org-layout comment).
- **Auth + deep link interaction:** because `useSession()` always returns
  null, a deep link into an org route currently lands on the sign-in
  scaffold via the root redirect; there is no post-login return-to-URL.

---

## 5. Permissions / module gating audit

### What gating actually is

There are exactly **three** client-side gating points, all driven by the
sidebar response `GET /sidebar/{orgId}/sidebar` (`useSidebar`,
`src/features/sidebar-module/sidebar-api.ts`). No other screen or action
checks anything client-side.

| Gating point | Code | Rule |
|---|---|---|
| Create sheet (4 actions) | `getVisibleCreateActions` (`src/app/(tabs)/lib/create-actions.ts:70-82`) | Offer action iff `sidebarImpliesCreate(sidebar, moduleKey)` — i.e. iff the sidebar option is visible at all |
| Home quick actions (6) | `visibleQuickActions` (`src/features/dashboard-module/lib/home.ts:96-108`) | Show action iff its module's sidebar option is present |
| More launcher | `groupSidebar` + server response (`src/features/more-module/more-screen.tsx:184`, `lib/grouping.ts`) | Only modules the server returned appear at all |

### What sidebar visibility actually means (verified against the server)

Server: `SIDEBAR_VISIBILITY_ACTIONS = ["read", "create", "update", "delete"]`
(`apps/server/src/api/modules/sidebar/sidebar.permission-map.ts:8`). An
option is visible to anyone holding **at least one** grantable action on the
module. It is module-level, not permission-level, and it also folds in the
module-enabled (entitlement) check via `requiresModuleEnabled`. The mobile
comments state this correctly — but see the correction in §5.1.

### 5.1 The documented residual gap is wrong: a per-key permissions endpoint EXISTS and mobile never calls it

Every mobile comment that touches this says no "my permissions" endpoint
exists (AUDIT.md gap 3; `sidebar-api.ts` header;
`create-actions.ts:55-64`; `home.ts:49-51`). **That is false on this branch.**

- `GET /roles/me/organizations/{orgId}/permissions`
  (`apps/server/src/api/modules/role/hono-routes/my-permissions.route.ts`,
  `operationId: getMyPermissions`, `MyPermissionsDtoSchema` in
  `packages/contracts/src/role/schemas.ts:137`) returns the caller's
  effective permissions in the org. Its own summary: *"My effective
  permissions in an organization (for sidebar / buttons)"*. It is mounted
  (`apps/server/src/api/routes.ts:165` mounts `roleRoutes` at `/roles`;
  `apps/server/src/api/modules/role/hono-routes/index.ts:28` registers
  `myPermissionsRoute`). It requires auth only, no permission — it is
  precisely the endpoint the mobile comments claim is missing.
- Mobile has **zero** references to it (`my-permissions`, `myPermissions`,
  `getMyPermissions`, `hasPermission` — no hits in `apps/mobile/src`).
  Web does not call it either (no hits in `apps/web/src`), so this is a
  repo-wide unused capability, not a mobile-only miss.

Consequence: per-key gating is implementable today with no backend work.
Until it is used, the residual gap below is real and larger than the
comments admit.

### 5.2 The residual gap, verified concretely

Because `sidebarImpliesCreate` is just "option visible":

- A user holding **only `read:vendor-bill`** sees the `vendorBill` sidebar
  option (read ∈ `SIDEBAR_VISIBILITY_ACTIONS`), is offered **"New bill"**
  in the Create sheet, and is offered the **"Create purchase order" /
  "Record payment"** style quick actions for any module they can read.
  Tapping navigates to the real create form; the form renders, accepts
  input, and only fails at submit with a server 403. Verified by reading
  the gating code path end to end — no per-key check exists between the
  sheet and the submit.
- The same applies to every in-list Create button: `ItemList`,
  `SalesOrderList`, `VendorBillList`, etc. render their Create button
  whenever the route passes `onCreate…` (e.g.
  `src/features/item-module/list/item-list-view.tsx:106-108`), with no
  sidebar or permission check in any list container. `useSidebar` is
  called in exactly three places (`(tabs)/_layout.tsx`,
  `dashboard-module/index.tsx`, `more-module/more-screen.tsx`) — never in
  a list, detail, or form screen.
- **No org route is gated at all.** Any `organization/[orgId]/…` route
  renders when reached directly (deep link, typed URL, or a stale
  bookmark), regardless of sidebar visibility. The only enforcement is
  the server returning 403/empty data, which surfaces as the screen's
  error state. A disabled module therefore does not appear as usable in
  the More launcher (the server filters it from the sidebar), but the
  same module's screens are still directly openable by URL.

### 5.3 Fail-open vs fail-closed (deliberate, asymmetric)

- **Create sheet fails OPEN:** `getVisibleCreateActions` returns *all four*
  actions when `sidebar` is `undefined` (not loaded, query failed, or no
  org) — "the sheet must not block creating because its own permission
  inference could not load" (`create-actions.ts:72-76`). On a sidebar
  outage, a read-only user is offered every create action.
- **Quick actions fail CLOSED:** `visibleQuickActions(null)` returns `[]`
  (`home.ts:101-102`) — on the same outage Home shows no quick actions.
- **More launcher fails CLOSED-ish:** sidebar error shows `ErrorState` +
  retry; no modules render.

The asymmetry is intentional per the comments, but the fail-open side only
makes sense while gating is an inference; once `getMyPermissions` is wired,
the sheet should fail closed like the quick actions.

### 5.4 Gating table — Phase 3–4 screens and Create-sheet actions

"Gated by" means client-side visibility only. Server-side permission
enforcement (403) applies to every mutation and is the only real
enforcement; it is not listed per row.

| Screen / action | Gated by (client) | Notes |
|---|---|---|
| Create sheet: New bill | Sidebar option `vendorBill` (visibility inference) | Read-only `vendor-bill` user still offered it (§5.2). Fail-open on sidebar failure |
| Create sheet: New customer | Sidebar option `customer` | Same |
| Create sheet: Stock adjustment | Sidebar option `inventoryAdjustment` | Same |
| Create sheet: Record payment | Sidebar option `customerPayment` | Same |
| Quick action: Record payment | Sidebar option `customerPayment` | Fail-closed on sidebar failure |
| Quick action: Create sales order | Sidebar option `salesOrder` | Same |
| Quick action: Add customer | Sidebar option `customer` | Same |
| Quick action: Create purchase order | Sidebar option `purchaseOrder` | Same |
| Quick action: Add item | Sidebar option `item` | Same |
| Quick action: Stock adjustment | Sidebar option `inventoryAdjustment` | Same |
| More launcher rows (14 mapped) | Sidebar response itself (server-filtered) | Unmapped 14 still render, tap = no-op (§2A) |
| Home tab, Inventory tab, Sales tab, Purchases tab | **Nothing** | Tabs always render; content depends on org only |
| `customers/*`, `vendors/*` (list/detail/create) | **Nothing** | Directly reachable; create button ungated |
| `items/*` (list/detail/create) | **Nothing** | Same |
| `warehouses/*` | **Nothing** | Same (no create screen exists) |
| `sales-orders/*`, `sales-invoices/*` | **Nothing** | Same |
| `customer-payments/*`, `vendor-payments/*` | **Nothing** | Same |
| `purchase-orders/*` (+ receipts/returns) | **Nothing** | Same |
| `vendor-bills/*` | **Nothing** | Same |
| `inventory-adjustments/*`, `inventory-transfers/*`, `stock-movements` | **Nothing** | Same |
| `accounting/*` (accounts, banking, journals, reports) | **Nothing** | Same; 3 of 4 screens are orphans (§2C) |
| In-screen actions (confirm/post/reverse/delete, where present) | **Nothing** | No `hasPermission` anywhere; server 403 only |
| Notifications bell (Home header) | **Nothing** | Opens screen that reports no backend |

**Ungated screens/actions: all 60+ org routes and every create form and
in-screen action.** The only client-side gating in the app is the three
entry points above, and all three are module-visibility inference, not
permission checks.

**Disabled module appearing as usable:** not in the More launcher (server
filters it) — but a disabled module's screens remain directly reachable by
URL and its create forms render and accept input until the server rejects
the submit. The "disabled features must not appear as usable" requirement
(user preference, 2026-12-01) is therefore only half-met: hidden from the
launcher, not from direct navigation.

---

## 6. UI states matrix

Legend: ✅ present, ❌ missing, — not applicable. "Success" means visible
confirmation after a completed action. **There is no Toast component in the
design system** (`src/design-system/` has `ErrorState`, `EmptyState`,
`LoadingSkeleton`, `Dialog`, `Button` — no toast), and no form in the app
shows a success toast or confirmation: success is silent navigation
(`router.back()` on create, `router.replace(…detail)` on create-bill /
create-order / record-payment). Verified in `create-item.tsx`
(`onSuccess={() => router.back()}`) and the vendor-bill / purchase-order /
vendor-payment create routes.

### List screens

| Screen (route → feature) | Loading | Empty | Error + retry | Success feedback |
|---|---|---|---|---|
| Items `(tabs)/items` → item list | ✅ skeleton (`SkeletonCard`/`LoadingSkeleton`) | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — (list) |
| Sales orders `(tabs)/sales-orders` → sales-order list | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Vendor bills `(tabs)/purchases` → vendor-bill list | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Customers, Vendors (party list) | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Sales invoices | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Customer payments, Vendor payments | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Purchase orders, receipts, returns | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Inventory adjustments, transfers | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Stock movements | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Warehouses | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Accounting: accounts, banking, journals | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |
| Accounting: reports | ✅ skeleton | ✅ `EmptyState` | ✅ `ErrorState` + refetch | — |

Every list screen covers loading / empty / error+retry. (Note: several
list *views* show no loading marker in the view file itself — e.g.
`purchase-order-list-view.tsx`, `vendor-bill-list-view.tsx` — because the
skeleton is rendered via `SkeletonCard` in the view while the `isLoading`
flag lives in the container; the state is present, just split across the
view/container pair.)

### Detail screens

| Screen | Loading | Empty / not-found | Error + retry | Success feedback |
|---|---|---|---|---|
| Item, Customer/Vendor, Warehouse | ✅ skeleton | ✅ not-found → `ErrorState` | ✅ + refetch | — |
| Sales order, Sales invoice, Vendor bill | ✅ skeleton | ✅ not-found → `ErrorState` (`sales-invoice-details.tsx:132-134` renders `notFoundTitle` when `!invoice`) | ✅ + refetch | — |
| Purchase order, receipt, return, delivery | ✅ skeleton | ✅ not-found → `ErrorState` | ✅ + refetch | — |
| Customer/vendor payment detail | ✅ skeleton | ✅ not-found → `ErrorState` | ✅ + refetch | — |
| Inventory adjustment / transfer detail | ✅ skeleton | ❌ no not-found/empty branch in the details view (error state only) | ✅ + refetch | — |
| Accounting: account / journal-entry detail | ✅ skeleton | ✅ `EmptyState` for empty sub-lists; not-found via error | ✅ + refetch | — |

Detail screens are in good shape; the only gap is the two inventory
detail views, which have no explicit not-found/empty branch (a missing id
falls through to the generic error state, which is acceptable but less
precise than the `notFoundTitle` pattern used by sales-invoice).

### Form screens (create / record)

| Screen | Submitting state | Validation errors | Submit-failure error | Success feedback |
|---|---|---|---|---|
| Create item | ✅ inputs disabled while `isPending` | ✅ per-field errors | ✅ inline `errorMessage` / root error | ❌ silent `router.back()` |
| Create customer/vendor | ✅ | ✅ | ✅ | ❌ silent back |
| Create sales order | ✅ | ✅ | ✅ | ❌ silent back |
| Create vendor bill | ✅ | ✅ | ✅ | ❌ silent `router.replace(…bill)` |
| Create purchase order | ✅ | ✅ | ✅ | ❌ silent `router.replace(…order)` |
| Record customer/vendor payment | ✅ | ✅ | ✅ | ❌ silent `router.replace(…payment)` |
| Create inventory adjustment / transfer | ✅ | ✅ | ✅ (mutation error surfaced) | ❌ silent back |
| Create account / journal entry | ✅ | ✅ | ✅ | ❌ silent back |
| Create purchase return | ✅ | ✅ | ✅ | ❌ silent back |

Forms are consistent: pending disables inputs, validation and submit
errors render inline, and "retry" is just resubmitting (no separate retry
control — acceptable). **Success feedback is missing on every form** —
the user gets no confirmation that the record was created, only a
navigation back to a list that may not have refetched yet. This is the
single app-wide states gap.

### Shell / other screens

| Screen | Loading | Empty | Error + retry | Notes |
|---|---|---|---|---|
| Home (DashboardView) | ✅ per-widget `SkeletonCard` + layout skeleton | ✅ `EmptyState` (no widgets) | ✅ per-widget `ErrorState` + `handleRetryWidget`; layout error + refetch; org error + refetch | Pull-to-refresh refetches layout + sidebar + widgets |
| More | ✅ sidebar skeleton; orgs loading; sync-counts skeleton | ✅ modules/orgs empty states | ✅ sidebar error + retry; orgs error + retry; sync-counts error + retry (tap row) | `lastSyncedAt` is always `null` — "last synced" never shown (no reader for `sync_state.lastSyncAt`); sync retry only re-reads outbox counts, promote/recover not wired |
| Create sheet | ✅ skeleton rows while sidebar loads | ✅ `EmptyState` when no actions visible | ❌ **no error state** — on sidebar failure it fails open and shows all 4 actions (§5.3), so the user never sees that gating failed | — |
| Notifications | — (nothing loads) | ✅ honest "unavailable" `EmptyState` | — | No loading/error states; acceptable for a static screen |
| Sign-in / sign-up / forgot-password | ❌ | ❌ | ❌ | Scaffold: title text only, no form at all (§1) |
| `+not-found` | — | ✅ message | ❌ no back/home action | Unstyled text; user must use system back |

---

## 7. Sign-out / org-switch safety

### Sign-out guard: EXISTS in code, and is wired — but currently guards a no-op

- **Guard implementation:** `getSignOutWarning()`
  (`src/lib/sync/signout.ts:10-24`). Reads real outbox counts via
  `getOutboxCounts()`; returns `null` when the outbox is empty, otherwise a
  blocking message: *"You have N change(s) waiting to sync (M failed).
  Signing out now will lose them — they exist only on this phone until the
  server confirms them. Sync first, or stay signed in."* (plus a failed-
  mutation note). `hasPendingOutbox()` (`signout.ts:26-29`) is exported but
  **never called anywhere** — dead code.
- **Wiring:** `handleSignOutPress` (`src/features/more-module/more-screen.tsx:254-263`)
  awaits the warning; no warning → `onSignOut()` at once; warning → sets
  `signOutWarning` + opens a blocking `Dialog` (`more-view.tsx:270-277`)
  and sign-out happens only on confirm (`handleSignOutConfirm`). The guard
  is never bypassed at the feature level.
- **What it does:** warns and requires confirmation. It does **not** block
  outright, does not offer "sync now" from the dialog, and does not drain
  the outbox.
- **The hole:** the route's `onSignOut` is a no-op
  (`src/app/(tabs)/more.tsx:60-62` — "No-op until sign-out is implemented
  (auth scaffold)"). There is no token-clearing, no DB wipe, no navigation
  anywhere in the app. So today the guard protects a sign-out that cannot
  happen; when real sign-out lands, the feature-level guard is already in
  place — but whoever wires it must confirm the route actually calls the
  guard path rather than clearing the session directly.
- **i18n nit:** the warning string is hardcoded English in `signout.ts`
  (template literal, no `t()`), unlike every other user-facing string.
  It will render in English in Arabic until a locale key is added.

### Org-switch guard: DOES NOT EXIST in either switch path

- **More switcher:** `handleSelectOrg` (`src/features/more-module/more-screen.tsx:246-249`)
  calls `orgCtx.setOrgId(orgId)` immediately, then best-effort
  `touchMembership` (POST `/organization-users/me/organizations/{orgId}/touch`,
  failure never blocks the switch). **No call to `getSignOutWarning()` or
  `hasPendingOutbox()` anywhere on this path.**
- **Dashboard org switcher:** `handleSelectOrg`
  (`src/features/dashboard-module/index.tsx:349-356`) does the same —
  `setOrgId` + `setOverrideOrgId` + `onOrgChange`, no outbox check.
  The org route's `onOrgChange` then does `router.replace` to the new
  org's home.
- **Consequence (stated carefully):** switching orgs is a local state
  change; it does not wipe anything, so pending captures are not deleted
  by the switch itself. But nothing verifies that the outbox drain is
  safe across an org change (whether pending entries are org-scoped, and
  whether a drain started under org A completes correctly after the
  switch to org B). That interaction was not verified in this audit and
  is not guarded or documented anywhere in the switch paths. The
  "warn before sign-out deletes a database with pending writes" rule
  (mobile AGENTS.md) has an org-switch-shaped hole next to it.
- **Selection persistence:** `orgId` is in-memory only (no AsyncStorage);
  a restart re-resolves to the first/most-recent org
  (`src/providers/org-context.tsx`).

---

## 8. Fix list (ordered by severity)

### P0 — blocks real use / correctness

1. **Auth is a dead end: sign-in has no form and `useSession()` always
   returns null.** The root redirect always lands on a title-only screen.
   Nothing else in this report is reachable in a real build until auth is
   wired. (`src/app/(auth)/sign-in.tsx`, `src/lib/auth/session.ts:17`.)
2. **Wire the existing permissions endpoint for per-key gating.**
   `GET /roles/me/organizations/{orgId}/permissions` already exists on
   the server and is mounted; mobile never calls it, and four separate
   comments assert it does not exist. Use it to replace the
   sidebar-visibility inference in the Create sheet, quick actions, and
   (new) route-level guards — a read-only `vendor-bill` user must not be
   offered "New bill". Correct AUDIT.md gap 3 and the comments in
   `sidebar-api.ts`, `create-actions.ts`, `home.ts` that state the
   endpoint is missing.
3. **Add an outbox guard (or a verified safe-switch proof) to org
   switching.** Both switch paths (`more-screen.tsx:246`, `dashboard-module/index.tsx:349`)
   change org with no pending-writes check. At minimum warn like sign-out
   does; ideally verify the drain is org-scoped and safe across a switch,
   and document it. Until then the sign-out guard's protection is
   incomplete — a user can switch orgs mid-drain with no warning.

### P1 — user-facing defects

4. **More launcher: 14 module rows look tappable and do nothing.**
   Either map them to real screens, or render them without `onPress`
   (no chevron, visibly unavailable) — a chevron that leads nowhere is
   worse than a missing row. (`src/app/(tabs)/more.tsx`,
   `src/design-system/list-row.tsx:35`.)
5. **Orphan accounting screens: banking, journal-entries list, reports
   have no inbound link.** Add an accounting hub or link them from the
   accounts screen / More finance section; otherwise they are
   deep-link-only screens in a shipped app.
6. **No success feedback on any form submit.** Add a toast (no Toast
   component exists — build one) or a confirmation on the destination
   screen. Silent `router.back()` after creating money/stock records is
   the one states gap present on every form.
7. **Form data lost on Android back with no warning.** Add a
   `beforeRemove` dirty check on create/record forms (react-hook-form
   `formState.isDirty` is already available).

### P2 — missing destinations / incomplete flows

8. **Activity feed: 3 of 6 types inert.** Add a `customer-payments/[paymentId]`
   detail route, and include `orderId` on receipt/delivery rows (or add
   flat detail routes) so tapping a receipt or delivery opens something.
   Until then, consider a non-pressable visual treatment so feed rows do
   not imply openability.
9. **Sign-out itself is a no-op.** When auth lands, wire the real
   sign-out through the existing `handleSignOutPress` guard path — do not
   clear the session from anywhere else — and add a "sync now" action to
   the pending-writes dialog instead of only Cancel / Sign out.
10. **Create sheet fails open on sidebar outage** (all 4 actions offered
    when the sidebar cannot load). Once per-key permissions are wired
    (fix 2), make it fail closed like the quick actions, and add an error
    state to the sheet so the failure is visible instead of silent.

### P3 — polish / hygiene

11. **Deep links:** add `android.intentFilters` / `ios.associatedDomains`
    if `https://` links should open the app; document the supported
    `avuny-books://` routes; add a post-login return-to-URL so a deep
    link survives sign-in.
12. **Sign-out warning is hardcoded English** (`src/lib/sync/signout.ts:14-22`);
    move it to contracts locales like every other string.
13. **Remove or use dead code:** `hasPendingOutbox()` is exported and never
    called; `(tabs)/create.tsx` redirect is intentional — keep, but note
    it in the route map (done above).
14. **Inventory adjustment/transfer detail views** have no explicit
    not-found branch (generic error only); align with the sales-invoice
    `notFoundTitle` pattern.
15. **`+not-found` screen** is unstyled text with no back/home action;
    give it a way out. **More screen** never shows "last synced"
    (`lastSyncedAt` is always null); wire a `sync_state` reader or drop
    the field from `SyncStatusView`.

---

## Verdict: is gating shippable as-is?

**No — not as permission gating.** What exists is module-visibility
gating at three entry points (Create sheet, quick actions, More launcher),
and it is honest about being an inference. The server 403 is the only real
enforcement, which is the correct layer for security — but the client will
happily let a read-only user open every create form, fill it in, and fail
at submit, and will let anyone open any screen directly by URL. That is a
UX-correctness failure, not a security hole, and it is fixable without any
backend work because the per-key permissions endpoint already exists and is
mounted. Wire `getMyPermissions`, make the Create sheet fail closed, and
gate the in-list Create buttons; then gating is shippable. The navigation
itself (routes, links, tabs, back) is in good shape: zero broken links,
real lists on all tabs, tab state preserved, and the only dead taps are the
14 unmapped More rows and the 3 inert feed types.
