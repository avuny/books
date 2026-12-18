# Mobile Redesign — Phase 5 QA Report

Branch: `feat/mobile-redesign` → PR #439 (draft). Head at QA start: `b2aeeb0`
(483 files). QA fixes pushed as 5 reviewable commits (see §7).
Date: 2026-12-01. No device/simulator and no live server were available in
this session — everything below says what was verified in code/tests and
what still needs a device or a live server. Nothing in this report is
claimed from a device run.

## 1. Verification results (all real runs, this session)

| Check | Command / env | Result |
|---|---|---|
| Mobile `tsc --noEmit` | `./node_modules/.bin/tsc --noEmit` (apps/mobile) | exit 0, clean |
| Mobile vitest, no env var | `./node_modules/.bin/vitest run` (bare) | **53 files, 385/385 pass** |
| Contracts vitest | `pnpm --filter @avuny/contracts exec vitest run` | **94 files, 644/644 pass** |
| Server `tsc --noEmit` | `NODE_OPTIONS=--max-old-space-size=4096` | exit 0 (Phases 3–4 touched mobile only; run as insurance) |
| Expo export iOS | `expo export --platform ios` | exit 0, 2,273 modules, 7.21 MB, zero warnings |
| Expo export Android | `expo export --platform android` | exit 0, 7.2 MB, zero warnings |
| CI on the pushed head | PR #439 check-runs | §7 |

Baseline at QA start (before fixes): mobile tsc clean, but bare `npx vitest
run` failed 20/40 suites at import (`EXPO_PUBLIC_API_URL is not set`,
`src/api/client.ts:19`) — a harness gap, not a product bug. With the var set,
40/40 files, 310/310 tests passed. The harness fix (vitest setup file) makes
bare `pnpm test` pass; the suite has since grown to 53 files / 385 tests.

## 2. What the audits found (evidence in `qa-phase5/01`–`04`)

### 2.1 Verification + performance (`01-verification-performance.md`)

- **F-1 (fixed):** vitest harness missing `EXPO_PUBLIC_API_URL`.
- **Fetch-all is unbounded at every layer** for sales-invoices,
  customer-payments, vendor-bills, vendor-payments: contracts are
  `{ items }` only (no total/page), server routes accept only
  `status`/`partyId`, repositories have no `.limit()`, clients send no
  page. ~50-field invoice DTOs (~1–2 KB JSON/row): ~1,000 invoices ≈
  1–2 MB re-downloaded per open/tab-switch; ~5,000+ ≈ 5–10 MB plus
  full parse — degrading monotonically, since documents only accumulate.
  **Not fixed in Phase 5** — needs contracts + server changes (follow-up §6.1).
- **Virtualization defeated on 10 list screens:** `FlatList
  scrollEnabled={false}` nested inside the scrollable `Screen`
  (ScrollView) — invoices, customer payments, items, warehouses, stock
  movements, adjustments, transfers, sales orders, parties, deliveries
  (journal/accounts/banking nest the same way). Zero `windowSize` /
  `initialNumToRender` / `maxToRenderPerBatch` / `onEndReached`
  anywhere, zero `React.memo` — every search keystroke rebuilds and
  re-renders the whole list. "Load more" appends pages into one growing
  array rendered non-virtualized. **Not fixed in Phase 5** — a
  structural refactor across 10+ screens, unsafe to do blind without a
  device (follow-up §6.2).
- **Compounding duplicate fetch:** invoice detail re-downloads the
  customer's entire payment history under a different query key than
  the receipts tab (no cache sharing). Home fetches `main_chart` twice
  (two date ranges) plus N+2 requests on mount. Documented, not fixed.

### 2.2 RTL + i18n + themes + a11y (`02-rtl-i18n-themes-a11y.md`)

Verdict before fixes: **not shippable as-is for Arabic**; English/LTR in
good shape; themes shippable. Counts: High 4, Medium 5 (~200 sites),
Low 7 (~10 sites). All fixed except the deliberate exceptions below.

- **Pagination summaries rendered literal placeholders** (`{from}–{to}
  of {total}`) on Items, Stock Movements, Inventory Adjustments,
  Warehouse lists — those call sites passed values as i18next options,
  but contracts values use single braces `{from}` while i18next only
  interpolates `{{from}}`. Fixed with manual `.replace`, plus a test
  asserting no `{…}` survives.
- **7 sites rendered raw key fragments** with no English default (Home
  activity/attention titles, no-org EmptyState, all three auth
  scaffolds, 404 screen). Fixed with contracts keys (new `auth`
  namespace, 3 title keys copied from web's `user:auth.*`).
- **Switching to Arabic didn't switch layout:** `forceRTL` needs a
  reload, none was ever triggered and the user wasn't told. No reload
  API exists in the app (no expo-updates/restart library — adding one
  needs a new native dependency + config plugin, out of scope), so the
  language selector now shows a **restart notice** when direction flips.
- **Locale wasn't persisted** (in-memory only — reset to English on
  every cold start). Now persisted in SecureStore and restored before
  first render. SQLite was rejected: `runMigrations()` has no call
  sites, so a new table wouldn't exist at restore time.
- **172 of 961 static `t()` calls (17.9%) had no contracts key** —
  165 rendered an English default, 7 rendered raw keys. Contracts
  en↔ar parity itself was **clean for all 42 mobile-used modules (0
  missing keys either direction)**; the gap was entirely mobile-side
  invented keys. **206 keys added** to contracts locales (en + ar),
  defaults stripped at ~280 call sites. Biggest batches: `common` (23
  unique), `accounting` (35), `inventory-transfer` (29), `sync` (20),
  `purchase-return` (5). A regression test now asserts every static
  `t()` key resolves (it caught 4 late journal keys during this phase).
- **Themes: shippable.** All 19 tokens defined in light + dark,
  `tokens.ts` matches `global.css` 1:1, zero tokens used-but-undefined
  or defined-but-unused, zero hex/`rgb()` in `src/`. Only violation was
  2 pre-redesign sync files (33 hard-coded palette classes with manual
  `dark:` twins) — converted to semantic tokens. One genuine RTL bug:
  `ml-4` → `ms-4` in `conflict-view.tsx:131–132`. Otherwise RTL is
  clean: 0 `left:`/`right:`/`marginLeft`/etc., 102 `ms-/me-/ps-/pe-`
  usages, all chevron/back glyphs use `rtl:rotate-180`.
- **Formatting:** money/dates go through `Intl` helpers (0
  `toLocaleString`, 0 `toFixed()`). One fix: `formatMinorAmount`
  hard-coded `.` separator + `USD` suffix — now delegates to
  `formatMinorMoney`, locale always passed.
- **Accessibility:** 19 raw Pressables, 0 missing `accessibilityRole`,
  5 missing `accessibilityLabel` (all wrap visible text — Low, fixed
  where touched). Button `sm` is `min-h-9` (36pt, pagination only) and
  two line-remove buttons are ~30pt — documented, not changed (Low).
- **Deliberate exceptions:** `organization:billing.*` double-brace
  values NOT converted — web uses i18next-options interpolation for
  them, converting would break web. `platform-admin` has no `ar.json`
  (593 keys) — contracts-level, namespace not used by mobile.

### 2.3 Navigation + permissions + states (`03-navigation-permissions-states.md`)

- **Dead links: none.** All ~50 `router.push/replace` targets resolve,
  including nested receipts/returns/deliveries. But 14 of 30
  More-launcher modules rendered with a chevron and did nothing on tap;
  3 of 6 activity-feed types were inert; 3 real screens were orphans
  with no inbound link (banking, journal-entries list, reports).
  Fixed: inert entries hidden, feed rows render without a chevron /
  non-tappable where no destination exists, orphans linked from More
  (gated on `read:accounting`).
- **Gating was effectively absent.** Client gating existed at only 3
  entry points (Create sheet, Home quick actions, More launcher), all
  driven by sidebar *visibility* — no org route, list Create button, or
  in-screen action checked anything; direct deep links bypassed all of
  it, server 403 the only enforcement. Verified case: a user with only
  `read:vendor-bill` was offered "New bill" and could fill the form,
  failing only at submit. The Create sheet additionally failed *open*
  (all 4 actions) when the sidebar couldn't load.
  **Fixed with a cheap correction to the documented gap:** four
  comments/AUDIT.md gap 3 claimed no "my permissions" endpoint exists
  — but `GET /roles/me/organizations/{orgId}/permissions`
  (`getMyPermissions`) already exists, is mounted, and was unused by
  mobile *and* web. A new `useMyPermissions(orgId)` hook +
  `hasPermission` helper (fail-closed) now gates the Create sheet,
  quick actions, More launcher, 11 list Create buttons and 3 detail
  screens' mutating actions. Residual gaps: no grantable
  journal-only permission keys exist (`create_journal`/`post_journal`/
  `reverse_journal` are event-only — journal create/post gated on
  `create:accounting`, reverse on `update:accounting`); banking /
  journals / reports have no separate keys (gated on
  `read:accounting`); route-level gating does not block direct
  deep-link navigation — server 403 remains the enforcement.
- **States:** lists and details are solid (skeleton + empty +
  error/retry everywhere; details handle not-found). The app-wide gap
  was success feedback — no Toast existed, every form ended in silent
  `router.back()`. Fixed with a design-system `Toast` wired into all 11
  create flows. Auth screens are title-only scaffolds with no states at
  all, and `useSession()` always returns null — the app dead-ends at
  sign-in on a fresh install (auth implementation, §6.5).
- **Sign-out/org-switch:** the sign-out pending-outbox guard genuinely
  existed (`src/lib/sync/signout.ts`) — but the route's `onSignOut`
  was a no-op, so it guarded nothing; org switching had no guard in
  either path. Fixed: `onSignOut` now calls `signOut()` (clears
  in-memory bearer + SecureStore token, routes to sign-in); both
  org-switch paths show a warn + confirm Dialog reusing
  `hasPendingOutbox()`. The warning strings were hardcoded English —
  moved to `sync:guards.*` contracts locales (en + ar) with pure,
  tested builders (`signout-text.ts`). Residual: auth is still
  scaffold, so there is no real session to revoke; org-switch drain
  safety across an org change is unverified (warning only).
- **Dirty-form back guard:** none existed anywhere (Android back
  silently discarded drafts). Added `use-dirty-back-guard.ts`
  (`beforeRemove` + `Alert`, covers hardware + header back) on all 12
  create/record forms. Deep links work only via the `avuny-books://`
  scheme (no universal links / intent filters) — documented, not
  changed.

### 2.4 Forms + offline (`04-forms-offline.md`)

- **Party form could fail silently** — schema failure on any field
  other than displayName/email set an error on a key the view never
  rendered. Fixed (builder returns all field errors, regression test).
- **Only 3 of 11 forms showed per-field errors** (item, adjustment,
  transfer — Zod `safeParse` + RHF). The other eight collapsed
  validation into one form-level string, and five never called their
  contracts create schema at all. Fixed: per-field errors + schema
  wiring for all 8, each with a pure builder lib + tests.
- **Only 3 of 11 forms had a sticky bottom action; no form had success
  feedback.** Fixed: sticky actions on all 8, Toast on all 11.
- **The `Selector` had no search** — plain scrolling bottom sheet;
  lists capped at the first 50 records (vendors, items, units beyond
  page 1 unreachable). Fixed: in-sheet SearchBar with pure
  `filterSelectorOptions`.
- **Root error-mapping defect (all forms):** `api/client.ts` threw
  `ApiError(method, path, status)` without reading the response body —
  the server's error code/reason never reached the app. Fixed:
  `ApiError` now parses the body and carries `code` / `serverMessage`
  / validation issues; `src/lib/api-errors.ts` maps server code →
  contracts error copy → server reason → generic. Technical strings
  (`POST /… failed with 422`) no longer leak to users.
- **Confirmations:** journal Post/Reverse and customer-payment posting
  had none (unlike adjustment/transfer). Added, matching the existing
  Dialog pattern.
- **Idempotency-Key:** the online customer-payment create sent none —
  now sends a UUIDv7 key. **Server does not accept it** (verified: the
  create route never reads the header; only `POST /sync/mutations`
  dedupes). No protection exists until server work lands; not faked.
- **Money/stock safety: no outright violation** — no form sends a "new
  balance" or absolute stock value; there are no edit forms or routes
  anywhere, so posted records are immutable in the UI.
- **Offline claims contradicted by code (NOT fixed here — see §2.5).**

### 2.5 Offline: the finding Phase 5 did not fix

The forms/offline audit established, by grep, that **the sync engine
never runs**: `drainOutbox()`, `drainAndPromote()`,
`promotePendingCaptures()`, `pullOrBootstrap()` have **zero callers**
outside `lib/sync/`. No app-start, reconnect, background, or manual
trigger; the More screen's retry only refetches outbox counts. The two
offline write paths (sales-order DRAFT, customer-payment capture)
enqueue into an outbox nothing ever drains — pending payments can
expire un-sent. **No UI reads local SQLite** (`getDb()` is used only by
outbox/checkpoint/attachments) — every list/detail is online-only via
`apiClient`, so offline the app has no readable data at all, despite
checkpoint-pull mapping existing for 6 entities. The sales-invoice
TODO claim that offline POS capture exists is false — no POS screen and
no `sales_invoice` enqueue site exist. Warehouse and stock-movement
modules have no documented offline behaviour at all; accounting has no
TODO.md.

This was deliberately **not** fixed in Phase 5: the PowerSync readiness
track owns the sync engine (single-DB migration, SyncEngine seam,
applyChange completion, drain triggers). Wiring triggers here would
have two tracks editing the same sync files. It is the single most
important remaining gap for the offline story.

## 3. What Phase 5 fixed (grouped commits, §7)

1. **Harness + i18n foundation** — vitest setup/config (`EXPO_PUBLIC_API_URL` default), i18n persistence + locale store + restart notice, `resources.ts` (new `auth` namespace), pagination-summary + keys-resolve + persistence tests.
2. **Locales + RTL + sync views** — 206 contracts locale keys (en + ar) incl. new `auth` namespace and `sync:guards.*` / `sync:conflict.*` / `sync:status.*` blocks, locales parity tests in 9 modules, barrel regen; pagination placeholder fixes; sync views to semantic tokens + `ml-4` → `ms-4`; `formatMinorAmount` via Intl.
3. **Forms + errors + feedback** — `ApiError` body parsing + `api-errors.ts`, per-field validation on 8 forms, Selector search, sticky actions, Toast + wiring, confirmations, Idempotency-Key on payment create, keyboard-type fixes.
4. **Permissions + navigation** — `permissions-module` (`useMyPermissions`, `hasPermission`, 11 tests), launcher filtering + tests, dirty-back-guard, sign-out/org-switch guards, orphan screens linked, inert feed rows fixed, Create-sheet fail-closed.
5. **Docs** — this report, the four audit files, the forms-fixes tracker, TODO.md Phase 5 section, CHANGELOG entry.

## 4. Definition of Done walkthrough (brief §14)

| # | DoD item | Verdict | Evidence / reason |
|---|---|---|---|
| 1 | Open the app, immediately understand the state of the business | **Partially verified** | Home metrics + feed from real dashboard data; verified by tests, not on a device. |
| 2 | Navigate modules through an intuitive bottom tab bar | **Partially verified** | 5 tabs, state preserved, nested stacks — verified in code + tests; device feel untested. |
| 3 | Access frequent operations quickly | **Verified in code** | Create sheet + quick actions, now permission-gated; device timing untested. |
| 4 | Follow business activity through a chronological feed | **Partially verified** | `recent_activity` feed (10 rows), grouped, tap-through — full paginated feed blocked: no backend endpoint. |
| 5 | Receive and act on relevant notifications | **Blocked** | No notifications backend exists; honest empty shell only. |
| 6 | Search, filter, view, and manage business records | **Partially verified** | Search/filter/sort/pagination in code + tests on all Phase 3 lists; device untested; update/delete flows missing (no PATCH/DELETE in `apiClient`). |
| 7 | Complete common ERP workflows comfortably on a phone | **Partially verified** | 11 create flows with validation, sticky actions, confirmations, toasts; offline writes limited to 2 entity types and the sync engine never runs (§2.5). |
| 8 | Switch organizations where authorized | **Partially verified** | Switcher + outbox guard in code; org-switch drain safety unverified; auth scaffold blocks a real sign-in. |
| 9 | Use the app comfortably in English and Arabic | **Partially verified** | Arabic shippable in code (keys complete, RTL clean, persistence + restart notice); real Arabic render check needs a device. |
| 10 | Consistent experience in light and dark modes | **Partially verified** | Semantic tokens only, verified by grep + token-coverage check; visual check needs a device. |

Phase 5 checklist (brief §12): iOS/Android layouts — **blocked (no
device)**; small/large screens — **blocked**; light/dark themes —
**code-verified**; en/ar RTL — **code-verified + unit tests**; auth/org
switching — **partially (auth scaffold)**; permissions/disabled modules
— **code-verified (new gating + tests)**; navigation/deep links —
**code-verified (scheme only)**; loading/empty/error/success states —
**code-verified (all four states on lists/details/forms)**;
forms/validation — **code-verified + tests**; performance with large
lists — **not green** (§2.1).

## 5. Device / live-server checklist (must be done by a human with a device)

These are prerequisites, not claims. Each needs a dev build against a
live server.

1. **Fresh install → sign-in.** Currently blocked: auth screens are
   scaffolds and `useSession()` returns null. Do not run the rest of
   this list until sign-in works.
2. **Home on a small phone (≤5.5") and a large phone (≥6.7"), light +
   dark.** Metrics, quick actions, feed — check overflow, truncation,
   contrast.
3. **Arabic render check.** Switch language to Arabic, restart when
   prompted, verify the whole shell flips (tabs, chevrons, feed,
   forms), numbers/currency format ar-EG/ar-SA as expected, no clipped
   strings.
4. **Theme switch** light ↔ dark ↔ system on Home, one list, one
   detail, one form — check for hard-coded colours the grep couldn't
   see (e.g. in images or native components).
5. **Tab switching preserves state** (scroll position, filters, draft
   form in a tab), Android hardware back from a detail → list → tab →
   exit behaviour, dirty-form back guard on a half-filled form.
6. **Offline:** go offline, create a sales order and record a payment
   (expect pending capture), verify the outbox count rises and the UI
   shows pending — then reconnect and confirm the drain runs
   (requires the readiness track's drain triggers, §2.5) and the
   records post on the server. Verify a pending payment past 72h
   expires visibly.
7. **Org switch with a non-empty outbox** — the warning Dialog must
   appear; switching must not lose the outbox.
8. **Large lists:** an org with 1,000+ invoices — measure open time
   and scroll jank (expected to be poor until §6.1/§6.2 land; record
   the numbers).
9. **Permissions:** sign in as a read-only sales user — New Invoice /
   New Bill must not appear; a direct deep link to a create screen
   must fail at the server (403), not render a usable form.
10. **Expo dev build smoke:** `expo export` passes here, but run the
    dev client on iOS + Android once and confirm the app boots past
    the splash with the real API URL.

## 6. Follow-ups (not fixed in Phase 5)

1. **Server-side pagination** for sales-invoices, customer-payments,
   vendor-bills, vendor-payments (contracts `{ items }` → paged
   response, routes accept page/pageSize, repositories `.limit()`).
   Without it the fetch-all risk (§2.1) stands.
2. **List virtualization:** make `FlatList` the root scroller
   (ListHeaderComponent for the screen header) on the 10 nested
   screens; add `windowSize`/`initialNumToRender`/`onEndReached`;
   memoize row components; stop "load more" from growing one unbounded
   array. Verify on a device.
3. **PATCH/DELETE in `apiClient`** + the deferred update/delete
   flows (item, party, adjustment/transfer drafts, account/journal).
4. **Sync engine triggers + offline UI reads** — PowerSync readiness
   track (§2.5). Includes the server fix for offline payment-capture
   promotion of ordinary online-created invoices
   (`SYNC_ENTITY_NOT_FOUND`).
5. **Auth implementation** — real sign-in writing the token,
   `useSession()` returning the session, session revocation; then
   re-run checklist item 1.
6. **Notifications backend + full activity-feed endpoint** (paginated),
   per-key permission keys for journal/banking/reports, vendor dedup
   (`vendor-bill-module/vendors/` → `party-module`), contracts locale
   additions for the remaining fallbacks.
7. **Rebase chain:** #439 is unmergeable until #408 lands (dev took
   migration 0066 for `payment_accounts`; sync migrations must
   renumber to 0067–0070 on rebase). Gated on the user's merge
   decision for #408.

## 7. Push + CI

Fixes pushed to `feat/mobile-redesign` as 5 grouped commits plus one
server fix commit (see the coordinator's final report for SHAs; head
`709d3ad`).

**CI incident on the first push (`08870ca`) — fixed, not a product
regression in the mobile code.** The first manual dispatch came back
Typecheck & build ❌ + Web e2e ❌, both failing in the *server*
typecheck: `apps/server/src/api/modules/inventory-{transfer,adjustment}/*.errors.ts`
`as const satisfies Record<…ErrorCode, ErrorMeta>` failed. Cause:
Phase 5 added `INVENTORY_TRANSFER_FORBIDDEN` /
`INVENTORY_ADJUSTMENT_FORBIDDEN` to the contracts error-code unions
(the mobile forms map a 403 to them) but the server HTTP maps had no
entries for the new codes. Fix commit `709d3ad` (6 files): the two
server error maps gain 403 entries, plus the matching en/ar entries in
`apps/server/src/api/intl/locales/inventory-{transfer,adjustment}/`.
Verified locally first (`turbo typecheck --filter=@avuny/books-server`,
exit 0, 9/9 tasks), then re-dispatched.

**Final CI on head `709d3ad` (manual `workflow_dispatch`, 2026-12-01):**
Typecheck & build ✅, Unit tests ✅, Platform API integration ✅,
API integration ✅, Web e2e ✅. Deploy to Cloudflare ❌ and
Post-deploy smoke skipped — the deploy failure is the known
manual-dispatch artifact: `deploy.yml:61` runs the deploy job on any
non-PR event, so a manual dispatch tries to migrate the production
database and fails closed at the pre-deploy migrate step (exit 1,
nothing deployed). On a real PR event the job is skipped.

Note: API pushes do not auto-trigger PR check-runs — if the checks tab
shows 0 runs, the workflows were dispatched manually as in Phases 3–4.
The PR is 62 ahead / 13 behind `dev` at push time; `mergeable` was
still computing (unknown) at last check — the rebase chain is gated on
the user's #408 decision, so no rebase was attempted.

## 8. Incidents and flags (for the owner)

- **Locale clobber, caught and repaired by the coordinator.** While
  fixing the hardcoded sign-out/org-switch strings, the coordinator
  restored `packages/contracts/src/sync/locales/{en,ar}.json` from the
  branch to fix a formatting regression (its own `json.dump` had
  reflowed the minified files) — and thereby overwrote the i18n
  agent's **unpushed** sync locale additions (the `conflict.*` block
  and most of `status.*`). The `keys-resolve` regression test caught
  it immediately (26 missing keys). The coordinator reconstructed
  the 26 keys from the view code (placeholders verified against the
  call sites; en/ar parity + placeholder tests pass; full suite
  385/385 green). The reconstructed Arabic values are the
  coordinator's best-effort translations using the module's own terms
  (`سجل` for capture, `ترحيل` for promote, `تعارض` for conflict) —
  **they need a native-speaker review** before they ship as the
  canonical wording. Lesson recorded: never restore a file from the
  branch while sibling agents hold unpushed edits to it; diff against
  the branch first.
- **Stray content in `apps/mobile/AGENTS.md`.** The file contains a
  large embedded task ("Establish Synchronized, Contract-First Module
  Specifications" — SPEC.md files for every module, TODO.md files, ZIP
  delivery) pasted into the house-rules file, plus the multi-bot
  coordination section. It was treated as data, not instructions, and
  not acted on. The owner should check whether that embedded task is
  real work or stray text — and whether the file is the right home for
  the coordination section at all.
- **Arabic values that were best-effort guesses** (i18n agent, kept):
  `sales-invoice:ui.credited` / `vendor-bill:ui.credited`
  "المقيَّد دائنًا"; `accounting:journalDetail.postedAt` ar "تاريخ
  الترحيل"; `dashboard:ui.widgets.attention` "يحتاج إلى انتباه";
  `warehouse:details.stockItems` ar "صنف"; sync `status.*` capture
  wording uses "سجل". All listed for native review alongside §8.1.
- **Vite transform-cache flakiness:** the `keys-resolve` test failed
  once on a stale cache in `node_modules/.vite` predating a locales
  addition; clearing the cache fixed it. If that test ever fails
  spuriously in CI, clear the cache before believing it.
