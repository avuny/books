# TODO — apps/mobile

Execution tracking for multi-step mobile work. Grouped into Todo /
InProgress / Done with dates and timestamps (`YYYY-MM-DD HH:mm`).
Finish one item completely (files, tests, typecheck) before moving
to the next.

## InProgress

- [ ] #954 — mobile app cannot be started locally without a phone
      (owner issue, 2026-12-07; owner: Avuny-Bot-006; branch
      `chore/954-mobile-local-dev-setup-006`, PR to dev, Refs #954)
  - [x] 2026-12-07 16:30 — Verified against current dev (a090eab7):
        no `.watchmanconfig` at the repo root; no preflight/doctor script;
        README had no emulator route and `.env.example` pointed at
        `http://localhost:3000` (wrong port, missing `/api`).
  - [x] 2026-12-07 16:45 — `.watchmanconfig` at the repo root
        (ignores `node_modules`, `dist`, `.turbo`, build output).
  - [x] 2026-12-07 16:50 — `scripts/doctor.mjs` preflight (zero deps):
        Node, pnpm, Watchman, inotify limit, `.watchmanconfig`, installed
        deps, built workspace packages, `.env` / API URL, Android SDK,
        Java 17, emulator binary, adb, connected target, KVM. Exits 1 on
        any required failure. Wired into `dev` (`--no-android`) and
        `android` (full checks) in `package.json`.
  - [x] 2026-12-07 16:55 — `scripts/doctor.test.ts`: 22 vitest tests
        (pure checks + `runChecks` with stubbed system access, including
        the #954 low-inotify failure). All pass.
  - [x] 2026-12-07 17:00 — `.env.example` fixed: emulator default
        `http://10.0.2.2:4000/api` with the port mapping for both local
        server paths (Node 4000, wrangler 8787) and the `/api` requirement.
  - [x] 2026-12-07 17:05 — README rewritten: preflight, install +
        build-workspace-packages steps, emulator route (API 34, `pixel_7`,
        `system-images;android-34;default;x86_64` — same as the CI preview
        job, PR #893), physical-device and iOS-simulator routes, web
        fallback, expanded troubleshooting.
  - [x] 2026-12-07 17:30 — Verified on dev e61b3bb7 (fresh clone,
        `pnpm install --frozen-lockfile` exit 0): workspace packages built
        directly with tsc (the `pnpm --filter ... build` path hits the
        sandbox chown EPERM quirk on its install check — same quirk as the
        2026-12-03 note; on a real machine the pnpm command works);
        mobile typecheck clean; full vitest 67 passed, 3 suites failed —
        pre-existing on clean dev, verified by stash comparison
        (PowerSync module resolution in 2 sync suites; engine.test.ts
        needs EXPO_PUBLIC_API_URL in the test env). `pnpm lint` fails on
        clean dev too (no eslint.config.* in apps/mobile) — pre-existing,
        out of scope.
  - [x] 2026-12-07 17:45 — Metro bundling verified on clean dev:
        `expo export --platform android` exit 0, 3.84 MB Hermes bundle.
        (`expo start` serves and reports running, but a bundle fetch via
        curl was not verified as a client flow — the dev client uses the
        manifest, not that URL. Web fallback is blocked on
        react-native-web, which is not installed — documented in the
        README as a follow-up, not fixed here.)
  - [x] 2026-12-07 18:00 — Rebased onto dev e61b3bb7 (2 new commits,
        docs + platform-site; neither touches these files). Re-ran the
        doctor tests, mobile typecheck and `expo export --platform
        android` on the new base — all pass; the verification notes
        above now read against e61b3bb7.
  - [x] 2026-12-07 18:10 — Draft PR opened to dev:
        https://github.com/avuny/books/pull/961 (branch
        chore/954-mobile-local-dev-setup-006, commit f32c8dea, base
        e61b3bb7, mergeable). Handoff posted on #954 (comment
        7485711978) and status on #117 (comment 7485712681). Refs #954,
        not Closes — the emulator evidence is still open (below).
  - [ ] Emulator evidence (OPEN): a no-phone machine starting the app
        on an emulator by the documented steps, with a screenshot or
        recording. This VM has no emulator and no KVM, so it cannot be
        produced here. Next step once PR #893 (CI emulator preview) merges
        to dev: dispatch the emulator workflow on this branch and attach
        the artifact. Until then the README steps are verified up to the
        Metro-bundling boundary only — do not claim the emulator run.

## Todo

- (none — #954 is the only item in flight)

## Done

- (none yet)

## Redesign phases 2-5 log (from feat/mobile-redesign, kept on rebase onto dev 153a60f1)

# Mobile Redesign — Phase 2 Foundation TODO (apps/mobile)

## Task Overview

Build the design system + i18n/RTL foundation for the Avuny ERP mobile app
redesign (Phase 2), on branch `feat/mobile-redesign` (base: feat/offline-sync,
PR #408). Foundation only — no screens yet. No new dependencies, no
permission/costing code, no server/contracts changes, no hard-coded
user-facing strings, no fake data.

## Pending

- [ ] Screens / navigation shell (later phase — not this task)

## In Progress

(none — foundation complete; screens/navigation are a later phase)

## Completed

- [x] Read AUDIT.md, apps/mobile/AGENTS.md, repo AGENTS.md, apps/web/AGENTS.md, packages/i18n/AGENTS.md; web i18n wiring (apps/web/src/i18n/resources.ts + i18n.ts) — completed: 2026-12-01 13:32
- [x] Semantic tokens: added primary-foreground, muted-foreground, secondary, secondary-foreground, destructive, destructive-foreground, success, warning, info, overlay to global.css @layer theme (light + dark); extended src/theme/tokens.ts — completed: 2026-12-01 13:35
- [x] Theme helper src/theme/use-theme.ts (setTheme/getTheme/useTheme around Uniwind.setTheme, default 'system'); exported from src/theme/index.ts — completed: 2026-12-01 13:35
- [x] i18n/RTL: src/i18n/resources.ts (mirrors web namespaces + sync), src/i18n/locale.ts (pure helpers), src/i18n/index.ts (init, I18nManager RTL on languageChanged, setLocale/getLocale), src/i18n/use-locale.ts — completed: 2026-12-01 13:40
- [x] Design system under src/design-system/ (17 components + barrel + 2 pure lib modules) — completed: 2026-12-01 13:45
- [x] Vitest tests: status-tone, trend, locale helpers (15 tests) — completed: 2026-12-01 13:47
- [x] Verification: mobile typecheck clean; new tests 15/15 pass — completed: 2026-12-01 13:48

## Decisions and Notes

- Mirror web's `resources.ts` exactly for locale namespaces (same
  `@avuny/contracts/<module>` translation imports, same namespace keys).
  Web has NO `sidebar` namespace (contracts `sidebar` module has no
  `locales/` dir) and NO `customer` namespace (customers are the `party`
  module) and NO `app` namespace — none are invented. Added `sync`
  namespace (exists in contracts, used by the mobile sync UI; web omits it).
- Locale preference is NOT persisted yet: no AsyncStorage in deps, and
  SecureStore is wrong for a non-secret. `setLocale` keeps the choice
  in-memory via i18next; persistence is a documented follow-up.
- `I18nManager.forceRTL` only takes full effect after a reload on
  React Native; the direction is applied on every language change and
  documented in `src/i18n/index.ts`.
- Uniwind API verified in the installed copy
  (`node_modules/uniwind/src/core/config/config.common.ts`):
  `Uniwind.setTheme('light' | 'dark' | 'system')`,
  `Uniwind.currentTheme`, `useUniwind()` returns
  `{ theme, hasAdaptiveThemes }`. No ThemeProvider needed.
- New semantic tokens added to `global.css` only where genuinely needed:
  `primary-foreground`, `muted-foreground`, `secondary`,
  `secondary-foreground`, `destructive`, `destructive-foreground`,
  `success`, `warning`, `info`, `overlay` (sheet/dialog backdrop).
  Light values are dark-on-light text-safe shades; dark values are the
  lighter counterparts so text on tinted backgrounds stays readable.
- Design-system components are pure: they accept already-translated
  strings as props and never call `t()` themselves.
- Icons are text glyphs only (`›`, `‹`, `⌕`, `▲`/`▼`, `✓`, `×`) — no new
  icon dependency, no emoji as UI icons.
- Touch targets are `min-h-11` (44pt) or larger on every pressable.
- RTL-safe: `flex-row` (flips automatically under RTL in React Native),
  `text-start`/`ps-`/`pe-`/`ms-`/`me-` utilities, `rtl:rotate-180` on the
  directional chevron/back glyphs; never `left`/`right`.
- Pure logic lives in RN-free modules so vitest can test it without
  React Native mocks: `src/design-system/lib/status-tone.ts`,
  `src/design-system/lib/trend.ts`, `src/i18n/locale.ts`.
- `src/providers/app-providers.tsx` needed NO change: i18n initialises
  (and applies RTL) on import of `src/i18n/index.ts`, and the providers
  already wrap the app in `I18nextProvider`.
- Text colour classes live on the `Text` element itself, never on a
  parent Pressable/View: React Native Text does not inherit colour.
  (Fixed in Button + StatusBadge during writing; status-tone lib
  exposes separate container/text class maps.)
- This copy has no `.git` directory; nothing is pushed or branched here
  by this task — the coordinator pushes.
- `pnpm install` was NOT run (separate install in progress); typecheck
  and tests were run directly via `node_modules/.bin/tsc` /
  `node_modules/.bin/vitest` to avoid touching the install.
- Full-suite `vitest run`: 3 other test files fail at import time with
  `EXPO_PUBLIC_API_URL is not set` (src/api/client.ts:19) —
  `src/features/{organization,dashboard,sidebar}-module/__tests__/*.test.ts`.
  Those files are other agents' work in this shared copy, not mine;
  the failure is a missing env var, not my code. My 3 files pass.
- `eslint src/design-system src/i18n src/theme` cannot run: there is no
  eslint.config.* in apps/mobile (pre-existing repo state; the lint
  script exists but ESLint 10 finds no config). Not fixed — out of scope.

## Modified Files

- `apps/mobile/global.css` — 10 new semantic tokens (light + dark):
  primary-foreground, muted-foreground, secondary,
  secondary-foreground, destructive, destructive-foreground, success,
  warning, info, overlay.
- `apps/mobile/src/theme/tokens.ts` — token names extended to match.
- `apps/mobile/src/theme/use-theme.ts` — NEW: setTheme/getTheme/useTheme.
- `apps/mobile/src/theme/index.ts` — re-exports theme helper.
- `apps/mobile/src/i18n/resources.ts` — NEW: mirrors web namespaces + sync.
- `apps/mobile/src/i18n/locale.ts` — NEW: pure coerceLocale/isRtlLocale/directionForLocale.
- `apps/mobile/src/i18n/index.ts` — rewritten: resources, defaultNS common, RTL via I18nManager, setLocale/getLocale.
- `apps/mobile/src/i18n/use-locale.ts` — NEW: useLocale() hook.
- `apps/mobile/src/i18n/__tests__/locale.test.ts` — NEW: 4 tests.
- `apps/mobile/src/design-system/index.ts` — NEW barrel (17 components).
- `apps/mobile/src/design-system/lib/status-tone.ts` — NEW pure mapping + class maps.
- `apps/mobile/src/design-system/lib/trend.ts` — NEW pure trendDirection/trendGlyph.
- `apps/mobile/src/design-system/__tests__/status-tone.test.ts` — NEW: 7 tests.
- `apps/mobile/src/design-system/__tests__/trend.test.ts` — NEW: 4 tests.
- `apps/mobile/src/design-system/*.tsx` — NEW: screen, app-header, card,
  metric-card, list-row, search-bar, filter-chips, status-badge, button,
  text-input, selector, bottom-sheet, dialog, empty-state,
  loading-skeleton, error-state, activity-feed-item, section-header.
- `apps/mobile/TODO.md` — NEW: this file.
- `apps/mobile/src/providers/app-providers.tsx` — unchanged (no change needed).

## Verification

- Typecheck: `cd apps/mobile && NODE_OPTIONS=--max-old-space-size=2048
  ./node_modules/.bin/tsc --noEmit` — exit 0, no output (clean).
  Run 2026-12-01 ~13:47.
- New unit tests: `./node_modules/.bin/vitest run
  src/design-system/__tests__ src/i18n/__tests__` — 3 files, 15/15
  tests passed. Run 2026-12-01 ~13:47.
- Full suite `vitest run`: 6 files — my 3 pass (15 tests); 3 others
  fail at import (`EXPO_PUBLIC_API_URL is not set`), pre-existing /
  other agents' files, unrelated to this work.
- No hard-coded colours: grep for `#[0-9a-f]` / `rgb(` in
  src/design-system, src/i18n, src/theme returns nothing (hex/rgb live
  only in global.css token definitions).
- No `pnpm install`, no push, no branches/PRs, no new dependencies,
  no server/contracts changes, no permission/costing code touched.

## Next Steps

- Run mobile typecheck + new unit tests; fix errors introduced.
- Later phases: navigation shell (tabs + Create sheet), Home feed,
  More screen, module tabs — all consuming this foundation.

---

# Mobile API-client data layer — Phase 2 (dashboard / sidebar / orgs)

Appended 2026-12-01 13:36 by the data-layer agent. The foundation section
above belongs to the design-system/i18n agent and is untouched.

## Task Overview

Dashboard widgets, sidebar (More screen / module launcher) and org switcher
hooks, built only on real, verified endpoints. Data layer only — no screens,
no components (another agent owns those). Base: `feat/offline-sync`
(PR #408). No new dependencies, no permission/costing code, no
server/contracts changes, no mock data.

## Pending

- [ ] Screens/components consuming these hooks (other agent owns this)
- [ ] Wire `useMyOrganizations` into the org switcher UI (other agent owns this)
- [ ] Wire `useSidebar` into the More screen / module launcher (other agent owns this)
- [ ] Wire dashboard hooks + normalisers into the Home screen (other agent owns this)
- [ ] Live verification against a running server (endpoints verified in code only so far)

## In Progress

- [ ] (none — data layer done, see Completed)

## Completed

- [x] Dashboard API layer: `useDashboardLayout`, `useDashboardWidget`, per-widget normalisers for all 14 widgets — completed: 2026-12-01 13:36
- [x] Sidebar API layer: `useSidebar`, `sidebarImpliesCreate` — completed: 2026-12-01 13:36
- [x] Organization API layer: `useMyOrganizations` — completed: 2026-12-01 13:36
- [x] Feature barrels updated (dashboard, sidebar, organization) — completed: 2026-12-01 13:36
- [x] Vitest tests for the normalisers (39 tests) — completed: 2026-12-01 13:36
- [x] Mobile typecheck clean — completed: 2026-12-01 13:36

## Decisions and Notes

- Endpoints re-verified in code before use (AUDIT.md §b confirmed):
  - Dashboard: `GET /dashboard/organizations/{orgId}/layout` and
    `GET /dashboard/organizations/{orgId}/widgets/{widgetId}?range=&from=&to=&compare=`
    (`/dashboard` mount in `apps/server/src/api/routes.ts`).
  - Sidebar: `GET /sidebar/{orgId}/sidebar` — full path is the `/sidebar`
    mount plus the module route path `/{orgId}/sidebar`, NOT `/{orgId}/sidebar`
    on its own (see `apps/server/src/api/modules/sidebar/hono-routes/get-my-sidebar.route.ts`).
  - Orgs: `GET /organization-users/me/organizations` — full path is the
    `/organization-users` mount plus `/me/organizations`.
  - All three return the `{ success: true, data }` envelope
    (`resultToResponse` in `packages/utils/src/response.ts`).
- Mobile normalisers validate that envelope; web's `normalizeDashboardLayout`/
  `normalizeDashboardWidget` parse the payload directly because Orval unwraps
  the body for web. The difference is deliberate and documented in
  `dashboard-api.ts`.
- Per-widget normalisers are ported verbatim from web
  (`apps/web/src/features/dashboard-module/lib/dashboard-kpi.ts`,
  `dashboard-widgets.ts`, `dashboard-format.ts`) and the server handlers
  (`apps/server/src/api/modules/dashboard/dashboard.{money,documents,aging,
  attention,activity,chart,stock}.ts`). Malformed payload → `null`, never a
  plausible zero. No field names invented.
- `sidebarImpliesCreate` is an inference, NOT an authoritative check:
  a visible sidebar option means the caller holds ≥1 grantable action on the
  module (`read`/`create`/`update`/`delete`), not specifically `create`.
  Server 403 remains the enforcement. Documented in `sidebar-api.ts`
  (AUDIT.md gap 3). An honestly-named alias `sidebarHasOption` is also exported.
- `useDashboardWidget` retry mirrors web: 403/404/422 are not retried, other
  failures retry up to 2 times; the status is read off mobile's `ApiError.status`
  (web reads it off the Axios error).
- Query keys mirror web's shape where sensible:
  `['dashboard', orgId, 'layout']`, `['dashboard', orgId, 'widgets', widgetId, params]`,
  `['sidebar', orgId]`, `['me', 'organizations']`.
- Vitest needs `EXPO_PUBLIC_API_URL` set at import time (`src/api/client.ts`
  throws if it is unset); the test run used
  `EXPO_PUBLIC_API_URL=http://localhost:3000/api`. Tests only exercise pure
  normalisers — no network calls, no mocks.
- ESLint was NOT run: `apps/mobile` has no `eslint.config.*` file, so
  `pnpm --filter @avuny/books-mobile lint` fails before checking anything.
  Pre-existing gap, not introduced by this work.

## Modified Files

- `apps/mobile/src/features/dashboard-module/types.ts` (new) — re-exports
  contract dashboard types + `DashboardRangeInput`, mirroring web.
- `apps/mobile/src/features/dashboard-module/dashboard-api.ts` (new) —
  `useDashboardLayout`, `useDashboardWidget`, envelope normalisers,
  per-widget normalisers for all 14 widgets, `formatDashboardMoney`,
  `formatDashboardChange`, `changeTone`, `sharePercent`, query-key helpers.
- `apps/mobile/src/features/dashboard-module/__tests__/dashboard-api.test.ts` (new) — 30 tests.
- `apps/mobile/src/features/dashboard-module/index.tsx` (modified) — barrel
  now also exports the API layer + types (keeps `DashboardView`).
- `apps/mobile/src/features/sidebar-module/types.ts` (new).
- `apps/mobile/src/features/sidebar-module/sidebar-api.ts` (new) —
  `useSidebar`, `normalizeSidebar`, `sidebarImpliesCreate`, `sidebarHasOption`.
- `apps/mobile/src/features/sidebar-module/__tests__/sidebar-api.test.ts` (new) — 6 tests.
- `apps/mobile/src/features/sidebar-module/index.ts` (new) — barrel.
- `apps/mobile/src/features/organization-module/types.ts` (new).
- `apps/mobile/src/features/organization-module/orgs-api.ts` (new) —
  `useMyOrganizations`, `normalizeMyOrganizations`.
- `apps/mobile/src/features/organization-module/__tests__/orgs-api.test.ts` (new) — 3 tests.
- `apps/mobile/src/features/organization-module/index.ts` (new) — barrel.

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api ./node_modules/.bin/vitest run
  src/features/dashboard-module/__tests__/dashboard-api.test.ts
  src/features/sidebar-module/__tests__/sidebar-api.test.ts
  src/features/organization-module/__tests__/orgs-api.test.ts`
  → 3 files, 39 tests, all passed (2026-12-01).
- `./node_modules/.bin/tsc --noEmit` in `apps/mobile` → exit 0, no errors (2026-12-01).
- No `pnpm install` run (per task; an install was running separately).
  `node_modules` was already present, so typecheck/tests ran against it.
- ESLint not run — no `eslint.config.*` in `apps/mobile` (pre-existing).
- No live-server verification yet (no running server in this session).

## Next Steps

1. Screens agent: consume `useDashboardLayout` + `useDashboardWidget` +
   the per-widget normalisers on Home; `useSidebar` on the More screen;
   `useMyOrganizations` in the org switcher.
2. Create-sheet agent: gate actions with `sidebarImpliesCreate` for display
   only, and handle server 403 on the create call itself.
3. Run the full mobile test suite + typecheck again after the screens land.
4. Fix the missing `apps/mobile` ESLint config (pre-existing; separate task).
5. Live smoke test against a running server once one is available.

---

# More screen — Phase 2 (§7, grouped module launcher)

Appended 2026-12-01 13:55 by the More-screen agent. The foundation and
data-layer sections above belong to other agents and are untouched.

## Task Overview

More screen for the Avuny ERP mobile app redesign (Phase 2), brief §7:
grouped module launcher driven by the REAL sidebar endpoint
(`GET /sidebar/{orgId}/sidebar`), plus organisation switcher, theme /
language settings, sync status and sign-out. Work only in the local
copy at `~/workspace/mobile-redesign` (branch `feat/mobile-redesign`).
No push, no `pnpm install`, no new dependencies, no permission/costing
code, no invented endpoints/fields, no fake data, no NativeWind.
Route `src/app/(tabs)/more.tsx` is owned by the navigation-shell agent
(running in parallel) — it imports `MoreScreen` from
`src/features/more-module/index.ts` (named + default export).

## Pending

- [ ] Route `src/app/(tabs)/more.tsx` wiring (navigation-shell agent owns
      this) — pass `onOpenModule` (map `item` → Items tab,
      `salesOrder` → Sales Orders tab; other modules have no mobile
      screen yet) and `onSignOut` (clear token, go to auth stack)
- [ ] `org-context` provider (`src/providers/org-context.tsx`) — the
      navigation-shell agent may add it; More screen currently holds
      the selected org in local state (first org by default) and must
      switch to `useOrg()` when the provider lands
- [ ] Live verification against a running server (endpoints verified in
      code only so far; no live sidebar/orgs calls made in this session)
- [ ] Contracts `more` locale namespace (en/ar) so the More-specific
      strings below stop rendering in English under Arabic — see Notes

## In Progress

- [ ] (none — More screen done, see Completed)

## Completed

- [x] More feature `src/features/more-module/` — completed: 2026-12-01 13:55
- [x] Pure grouping lib + vitest tests (12 tests) — completed: 2026-12-01 13:55
- [x] Mobile typecheck: only error is `screen.tsx` (concurrent agent's
      file, not mine) — completed: 2026-12-01 13:55

## Decisions and Notes

- Source of truth for grouping: the sidebar RESPONSE itself
  (`SidebarDto` — headings are the six registry groups from
  `SIDEBAR_GROUPS` in `packages/contracts/src/modules/registry.ts`,
  each with server-localised labels + permission/module-filtered
  options, in display order). `lib/grouping.ts` only re-buckets those
  six headings into the brief's five sections:
  `sales`+`crm`+`purchases` → Business, `inventory` → Inventory,
  `accounting` → Finance, `users` → Administration. The map is an
  exhaustive `Record<SidebarHeadingType, MoreSectionId>` — a new
  server group is a type error until the brief covers it.
- Only sidebar-returned modules are shown; empty sections are omitted,
  never rendered with fake rows. Within a section, server order is kept.
- `peopleOperations` never renders today: the registry has no HR /
  employees / attendance / payroll modules. It stays in
  `MORE_SECTION_ORDER` so it appears automatically if a future heading
  maps to it. Finance is a single "Accounting" row today (the
  registry's only `accounting` option); banking/cash, chart of
  accounts, journals, expenses and reports are all inside it server-side.
  Administration shows only Roles / Members / Organization invitations —
  organisation settings, preferences and subscription/plan have no
  sidebar option in the registry, so they do not appear.
- No `org-context` provider exists yet (`src/providers/` has only
  `app-providers.tsx`), so the container uses `useMyOrganizations()`
  + local selected-org state, defaulting to the first org. Switching
  also POSTs the real
  `/organization-users/me/organizations/{orgId}/touch` endpoint
  (mark most recently used), best-effort — a failure never blocks the
  (local) switch.
- Functional rows: org switcher (real orgs, refetches sidebar),
  theme Selector (Light/Dark/System via `useTheme`/`setTheme`),
  language Selector (English/العربية via `useLocale`/`setLocale`),
  sync status (`SyncStatusView` with REAL local outbox counts from
  `getOutboxCounts()`; retry re-reads the outbox). Callback-only rows:
  every module launcher row calls `onOpenModule(moduleKey)` — the
  feature never navigates and no mobile destination exists yet except
  Items and Sales Orders (route maps those two).
- Sign-out preserves the guard: `getSignOutWarning()` runs first; no
  pending writes → `onSignOut()` at once; pending writes → blocking
  Dialog with the warning, sign-out only on confirm. What sign-out
  DOES is the route's job (`onSignOut` prop): no token-clearing exists
  in the app yet (auth is scaffold, `useSession()` returns null).
- Sync `lastSyncedAt` is NOT wired (passes null): it lives in the
  `sync_state.lastSyncAt` column but there is no reader for it and no
  session/user id on mobile yet to scope the row — the settings tab
  passes null for the same reason. `SyncStatusView` promote/recover
  actions are not wired here either (promotion needs capture listing +
  org/device context — sync-screen scope). There is no
  `settings/sync` screen to link to; the reused `SyncStatusView` IS
  the sync section (it renders cleanly, with real counts).
- `SyncStatusView` itself uses hard-coded neutral Tailwind classes
  (`bg-white`, `dark:bg-neutral-900`, …) instead of semantic tokens —
  pre-existing code in `src/lib/sync/`, not rewritten here.
- Copy: real contract keys where they exist
  (`organization:dashboard.userMenu.signOut`,
  `user:settings.header`, `common:actions.cancel`,
  `common:combobox.retry`, `sync:status.title`). No `more` locale
  namespace exists in contracts and none was invented, so
  More-specific strings use `t('more.…', '<English default>')` — the
  same default-value pattern `SyncStatusView` already uses. In Arabic
  those strings render in English until a contracts `more` namespace
  lands; module labels are unaffected (the server localises them).
- Container/view split mirrors the repo rule (views pure, containers
  build copy; features never navigate). `MoreScreen` is split into an
  outer container (orgs, theme, locale, sign-out flow) and an inner
  container (`MoreScreenContent`, mounted only once an org is known)
  so `useSidebar` is never called with an empty org id — `useSidebar`
  itself was NOT modified.
- `useSidebar` was not changed and no `sidebar-api`/`orgs-api` files
  were touched.

## Modified Files

- `apps/mobile/src/features/more-module/types.ts` (new) — `MoreSectionId`,
  `MoreModuleRow`, `MoreSection`, `MoreCopy`, `MoreScreenProps`.
- `apps/mobile/src/features/more-module/lib/grouping.ts` (new) — pure
  `groupSidebar`, `MORE_SECTION_ORDER`,
  `SIDEBAR_HEADING_TO_MORE_SECTION`.
- `apps/mobile/src/features/more-module/more-view.tsx` (new) — pure view
  (Screen/AppHeader/Card/ListRow/SectionHeader/Selector/Dialog/
  EmptyState/ErrorState/LoadingSkeleton + `SyncStatusView`).
- `apps/mobile/src/features/more-module/more-screen.tsx` (new) —
  container (`MoreScreen`, default-exported too) + inner
  `MoreScreenContent`; builds copy, owns org state, sign-out flow.
- `apps/mobile/src/features/more-module/index.ts` (new) — barrel;
  named + default export of `MoreScreen`.
- `apps/mobile/src/features/more-module/__tests__/grouping.test.ts`
  (new) — 12 tests, pure logic only, no network.
- `apps/mobile/TODO.md` — this section appended.

## Verification

- `EXPO_PUBLIC_API_URL=http://localhost:3000/api
  ./node_modules/.bin/vitest run
  src/features/more-module/__tests__/grouping.test.ts`
  → 1 file, 12/12 tests passed (2026-12-01).
- `./node_modules/.bin/tsc --noEmit` in `apps/mobile` → 1 error, NOT
  mine: `src/design-system/screen.tsx(37,11)` — a concurrent agent
  added a `refreshControl?: ReactElement` prop (Home-screen
  pull-to-refresh work); untyped `ReactElement` is not assignable to
  `RefreshControlProps`. My files are clean (my one error during the
  run, a wrong `../../sync/` import path, was fixed and re-verified).
  Left untouched — another agent's in-flight file, and this task's
  scope is errors I introduced.
- No hard-coded colours: grep for hex/`rgb(` in
  `src/features/more-module` returns nothing. No `left-`/`right-`
  classes; chevrons flip via the design system's `rtl:rotate-180`.
- No `pnpm install`, no push, no branches, no new dependencies, no
  server/contracts changes, no permission/costing code touched.
- NOT verified live: no running server in this session, so no real
  sidebar/orgs response was rendered; no device/Expo run (route
  `more.tsx` does not exist yet — navigation-shell agent owns it).

## Next Steps

1. Navigation-shell agent: create `src/app/(tabs)/more.tsx` rendering
   `MoreScreen` with `onOpenModule`/`onSignOut`; then run typecheck +
   full test suite again (the `screen.tsx` error above must be fixed
   by its owner first).
2. When `org-context` lands, switch `MoreScreen` from local org state
   to `useOrg()`.
3. Contracts: add a `more` locale namespace (en/ar) and register it in
   mobile `resources.ts`; replace the `t('more.…', default)` calls.
4. Sync follow-ups: wire a `lastSyncAt` reader once a session/user id
   exists on mobile; wire promote/recover in the sync screen, not here.
5. Live smoke test against a running server once one is available.

---

# Home screen — Phase 2 (dashboard-module)

Appended 2026-12-01 13:42 by the Home-screen agent. The sections above
belong to the foundation, data-layer and other concurrent agents and are
untouched.

## Task Overview

Home screen (brief §4) built ONLY on real APIs: org switcher
(`GET /organization-users/me/organizations`), metrics + activity from
`GET /dashboard/organizations/{orgId}/layout` +
`GET /dashboard/organizations/{orgId}/widgets/{widgetId}`, quick
actions gated by `GET /sidebar/{orgId}/sidebar` + `sidebarImpliesCreate`.
Pure view + container, no navigation from the feature (callbacks only),
no new dependencies, no permission/costing code, no fake data.

## Pending

- [ ] Wire `useOrg()` from `src/providers/org-context.tsx` when the
  navigation-shell agent lands it (it did not exist at build time);
  the seam is `DashboardView`'s `orgId` prop / `onOrgChange` — local
  state + first-org default is the interim behaviour
- [ ] Live smoke test against a running server (endpoints verified in
  code only so far; no server was running in this session)
- [ ] Routes for quick actions / activity rows: `(tabs)/index.tsx`
  and `organization/[orgId]/index.tsx` currently pass no
  `onAction`/`onOpenActivity`, so taps call the callback and the route
  shows nothing yet — wire destinations when those screens exist
- [ ] Contracts follow-up: add greeting keys and Today/Yesterday/
  Earlier activity-group keys to the dashboard locale (en/ar); then
  replace the `Intl.RelativeTimeFormat` group headers and the org-name
  header in the container with `t()` keys (see Decisions)

## In Progress

- [ ] (none — Home screen done, see Completed)

## Completed

- [x] Pure logic `src/features/dashboard-module/lib/home.ts`:
  `orgInitials`, `visibleQuickActions`, `groupActivityRows`,
  `chartSeriesTotals` — completed: 2026-12-01 13:42
- [x] Pure view `src/features/dashboard-module/dashboard-view.tsx`
  (`DashboardHomeView`): header, metric grid, quick-action grid,
  attention, text summaries, grouped activity feed — completed:
  2026-12-01 13:42
- [x] Container rewrite `src/features/dashboard-module/index.tsx`
  (`DashboardView` + per-widget `WidgetLoader`): org resolution,
  layout/sidebar queries, pull-to-refresh, per-widget retry — completed:
  2026-12-01 13:42
- [x] Route `src/app/organization/[orgId]/index.tsx`: passes the URL
  `orgId` and navigates on org switch; `(tabs)/index.tsx` already a
  thin `DashboardView` wrapper, unchanged — completed: 2026-12-01 13:42
- [x] Tests `__tests__/home.test.ts` (11 tests, pure logic, no network)
  — completed: 2026-12-01 13:42
- [x] Verification: mobile typecheck clean; 50/50 tests pass across
  dashboard-api (30), home (11), sidebar (6), orgs (3) — completed:
  2026-12-01 13:42

## Decisions and Notes

- No greeting: no greeting / "good morning" key exists in ANY
  contracts locale (grep 2026-12-01); no key was invented and nothing
  hard-coded. Header shows org name + `dashboard:ui.subtitle`.
- No Today/Yesterday/Earlier keys exist in any contracts locale
  either. Group headers use `Intl.RelativeTimeFormat(locale,
  {numeric:'auto'})` for today/yesterday and a locale-formatted date
  range for earlier rows — platform locale data, same category as
  date/money formatting, not invented copy. Contracts keys are the
  follow-up (see Pending).
- Avatar is org initials (`orgInitials`) in a primary-coloured circle.
  No user profile/avatar endpoint exists (AUDIT.md gap 4); no name or
  photo is invented or fetched.
- No notifications badge or icon (AUDIT.md gap 1): no backend, nothing
  real to show; a dead bell would imply notifications exist.
- Record Expense omitted: no `expense` module exists in
  `packages/contracts/src/modules/registry.ts` and no expense route in
  `apps/server/src/api/routes.ts` — no sidebar option to gate on, no
  endpoint to call. Asserted in the tests (`QUICK_ACTION_ORDER` has no
  `record_expense`).
- Quick-action gating uses the `customer` sidebar option for Add
  Customer (registry key is `customer`/`vendor`, not `party`) and the
  same `sidebarImpliesCreate` inference as the Create sheet (visible =
  ≥1 grantable action, not proof of `create`; server 403 enforces).
- Quick-action labels reuse existing keys only: Create Invoice is
  composed from `common:actions.create` + `common:entities.invoice`
  (the `common:msgs.actionThingTitle` "{action} {thing}" pattern);
  Record Payment `customer-payment:ui.dialog.open`; New sales order /
  New purchase order / New adjustment from the modules'
  `list.newButton`; New customer `party:actions.create.CUSTOMER`;
  Create item `item:actions.create`. No "Stock Adjustment" key
  exists — the button reads "New adjustment".
- Only widgets the layout returns are rendered, in layout order.
  KPI widgets (income/expenses/net_profit/cash_on_hand/sales/
  purchases/stock_value) + receivables/payables (aging total, overdue
  as the previous-period line) render as MetricCards with exact
  `formatDashboardMoney` values and `changeTone`-derived delta tones.
  `main_chart` renders as a text summary of exact per-series totals
  (no chart — Phase 4); `cash_breakdown` as total + account count;
  `stock_snapshot` as below-reorder + zero/negative counts; attention
  as ListRows. A malformed widget payload shows the per-widget error
  slot, never a plausible zero.
- Activity feed is the `recent_activity` widget only: 10 posted
  documents max, grouped today/yesterday/earlier from the row date,
  `postedAt` as the timestamp. No pagination, no "view all" — no feed
  endpoint exists (AUDIT.md gap 2); the cap is documented in code.
- `useDashboardLayout` / `useDashboardWidget` / `useSidebar` gained
  an optional `{ enabled?: boolean }` option (additive, existing
  callers unaffected) so the container does not fetch before an org
  is known. `Screen` gained an optional `refreshControl` prop for
  pull-to-refresh (additive).
- Per-widget loading uses one `WidgetLoader` child per layout widget
  (hooks cannot loop over a variable-length layout); each reports its
  load up via a stable callback with an identity check, so the screen
  shows per-widget skeletons instead of blocking on the slowest
  widget. Pull-to-refresh refetches layout + sidebar and invalidates
  the widget queries.
- During this session a concurrent agent's `src/features/more-module/`
  briefly broke typecheck (bad import path); it was fixed by that
  agent before final verification — not touched here.
- ESLint not run: `apps/mobile` has no `eslint.config.*`
  (pre-existing; same as the foundation agent's note).

## Modified Files

- `apps/mobile/src/features/dashboard-module/lib/home.ts` (new)
- `apps/mobile/src/features/dashboard-module/dashboard-view.tsx` (new)
- `apps/mobile/src/features/dashboard-module/index.tsx` (rewritten
  container; keeps the `dashboard-api` + types re-exports)
- `apps/mobile/src/features/dashboard-module/__tests__/home.test.ts` (new)
- `apps/mobile/src/features/dashboard-module/dashboard-api.ts`
  (optional `enabled` on `useDashboardLayout`/`useDashboardWidget`)
- `apps/mobile/src/features/sidebar-module/sidebar-api.ts` (optional
  `enabled` on `useSidebar`)
- `apps/mobile/src/design-system/screen.tsx` (optional
  `refreshControl` prop)
- `apps/mobile/src/app/organization/[orgId]/index.tsx` (passes URL
  orgId, navigates on org switch)
- `apps/mobile/src/app/(tabs)/index.tsx` — unchanged (already a thin
  `DashboardView` wrapper)
- `apps/mobile/TODO.md` — this section appended

## Verification

- `./node_modules/.bin/tsc --noEmit` in `apps/mobile`
  (`NODE_OPTIONS=--max-old-space-size=2048`) → exit 0, no errors
  (2026-12-01). One error I introduced along the way (Screen
  `refreshControl` typed as plain `ReactElement`) was fixed by
  typing it `ReactElement<RefreshControlProps>`.
- `EXPO_PUBLIC_API_URL=http://localhost:3000/api
  ./node_modules/.bin/vitest run
  src/features/dashboard-module/__tests__
  src/features/sidebar-module/__tests__
  src/features/organization-module/__tests__` → 4 files, 50/50 tests
  passed (2026-12-01).
- No `pnpm install`, no push, no new dependencies, no server/contracts
  changes, no permission/costing code touched.
- No live-server verification yet (no running server in this session).

## Next Steps

1. Navigation-shell agent: add `src/providers/org-context.tsx`,
   then wire `useOrg()` into `DashboardView` (see Pending).
2. Wire `onAction` / `onOpenActivity` destinations in the two routes
   as those screens land.
3. Contracts: greeting + Today/Yesterday/Earlier locale keys, then
   replace the `Intl.RelativeTimeFormat` headers.
4. Live smoke test against a running server once one is available.

---

# Navigation shell — Phase 2 (tabs + Create sheet + org context)

Appended 2026-12-01 13:45 by the navigation-shell agent. The sections
above belong to other agents and are untouched.

## Task Overview

Navigation shell for the mobile redesign (Phase 2), on branch
`feat/mobile-redesign`. 5 tabs (Home, Inventory, Sales, Create,
Purchases, More), central Create bottom sheet gated by the sidebar,
Purchases + More tab routes, current-org context for the per-org
hooks. No new dependencies, no permission/costing code, no
server/contracts changes, no invented endpoints, no fake data, no
push (local copy only).

## Pending

- [ ] Phase 3: create screens — wire each Create-sheet action to its
  route in `src/app/(tabs)/_layout.tsx` `handleActionPress` (today
  all five show the Phase 3 Dialog; no create route exists yet).
- [ ] Phase 3: purchases screens — replace the `purchases.tsx`
  EmptyState with real lists on the vendor-bill / purchase-order
  endpoints.
- [ ] More agent (or follow-up): align `MoreScreen`'s local org
  selection with `useOrg()` — it keeps its own `selectedOrgId`
  state today, so switching org in More does not change the shell's
  `orgId` (Create sheet, dashboard). Its own comment anticipates the
  provider landing.
- [ ] Contracts: a `more` namespace (`more.title` etc.) and
  `navigation.*` Phase-3 keys, then drop the `t(key, 'English
  default')` fallbacks (they render in English in Arabic until then).
- [ ] Live verification against a running server + a real device
  (raised Create button, tab tints, RTL tab bar).

## In Progress

(none — navigation shell complete; see Completed)

## Completed

- [x] Org context: `src/providers/resolve-org.ts` (pure
  `resolveOrgId`) + `src/providers/org-context.tsx` (`OrgProvider`,
  `useOrg()`) + mounted in `app-providers.tsx` — completed:
  2026-12-01 13:42
- [x] Tab layout rewrite: `src/app/(tabs)/_layout.tsx` — 5 tabs +
  central raised Create button + Create BottomSheet + Phase 3
  Dialog — completed: 2026-12-01 13:43
- [x] Create gating helper: `src/app/(tabs)/lib/create-actions.ts`
  (`getVisibleCreateActions`) — completed: 2026-12-01 13:42
- [x] Routes: `src/app/(tabs)/create.tsx` (redirect home),
  `src/app/(tabs)/purchases.tsx` (EmptyState + More button),
  `src/app/(tabs)/more.tsx` (thin wrapper over `MoreScreen`) —
  completed: 2026-12-01 13:43
- [x] Deleted `src/app/(tabs)/settings.tsx` (only the old tab
  layout referenced it; settings live in the More screen now) —
  completed: 2026-12-01 13:44
- [x] Additive `enabled` option on `useSidebar` /
  `useMyOrganizations` (no query without a session / org id) —
  completed: 2026-12-01 13:42
- [x] Tests: `create-actions.test.ts` (4), `resolve-org.test.ts`
  (4) — completed: 2026-12-01 13:44
- [x] Verification: mobile typecheck clean; new tests 8/8; full
  suite 10 files / 85 tests pass — completed: 2026-12-01 13:44

## Decisions and Notes

- Org resolution: `GET /organization-users/me/organizations`
  (`useMyOrganizations`, real endpoint, most recent first). No
  selected-org mechanism existed — the `(tabs)` group is not nested
  under `organization/[orgId]/`. `resolveOrgId`: explicit selection
  wins while still listed, else first org, else `null`. Selection is
  in-memory only (no AsyncStorage in deps; same as the locale
  choice). Query gated on a session (`useSession()` is scaffold and
  returns null, so on a fresh install the provider reports no orgs
  and no per-org query fires).
- Create-sheet gating: `sidebarImpliesCreate(sidebar, moduleKey)`
  per action — module keys (sidebar option names, camelCase):
  `salesInvoice`, `vendorBill`, `customer`, `inventoryAdjustment`,
  `customerPayment`. Visible implies ≥1 grantable action, NOT
  specifically `create`; server 403 is the enforcement (documented
  in `create-actions.ts`). Sidebar `undefined` (not loaded / query
  failed / no org) offers all five — the sheet must not block
  creating because its own inference could not load.
- No create route exists under `src/app` (the item create form is a
  stub component, not a route), so all five actions show the Phase 3
  Dialog today; no stub create-screens were created and no fake
  navigation was wired. The sheet submits nothing — offline creates
  will go through the sync outbox as captures in Phase 3.
- Tab labels fixed to real contracts keys; the scaffold's were
  mostly broken: `dashboard:title` does not exist (Home now
  `common:headers.home`), `salesOrder:` is the wrong namespace
  (Sales now `sales-order:list.title`), `settings:title` has no
  namespace. Purchases reuses the dashboard chart-series label
  `dashboard:ui.series.purchases` ("Purchases"); More uses the same
  `t('more.title', 'More')` default-value fallback the More screen
  uses, so tab and screen agree. Missing-key strings use the
  `t(key, 'English default')` pattern the More agent and
  `SyncStatusView` already use — no contracts change was made (that
  would need a `@avuny/contracts` rebuild; `dist/` is what mobile
  resolves) and no strings are hard-coded outside `t()`.
- Central button: `Tabs.Screen name="create"` with a custom
  `tabBarButton` (raised `bg-primary` circle, "+") that opens the
  sheet and never navigates; `props.children` (icon + label) and
  `props.onPress` are intentionally not used. `(tabs)/create.tsx`
  redirects home for deep links. Default tab-bar variant is `uikit`
  (verified in the installed `@react-navigation/bottom-tabs` 7.22
  source), whose tab items use `overflow: visible`, so the raised
  circle is not clipped on either platform. Tab state is preserved
  by default (no `unmountOnBlur`); Android back is Expo Router
  default; no custom back handling.
- Tab tints resolve the Uniwind semantic tokens at runtime
  (`useCSSVariable('--color-primary' | '--color-muted-foreground')`,
  theme-aware); a token that cannot be resolved falls back to the
  navigator default.
- Tab icons are non-directional text glyphs (⌂ ▦ ◆ ▣ •••, +), no
  new icon dependency, no emoji.
- More route: renders the More module's default `MoreScreen` (it
  landed while this task ran) with `onOpenModule` mapping only
  `item` → Items and `salesOrder` → Sales Orders (the only mobile
  screens that exist) and a no-op `onSignOut` (auth is scaffold; no
  token-clearing exists yet).
- `settings.tsx` deletion is safe: the only reference was the old
  tab layout. `SyncStatusView` lives in `src/lib/sync/`, not in the
  deleted file, so the More screen's sync section is unaffected.
- Concurrent-edit note: `src/features/sidebar-module/sidebar-api.ts`
  gained its `enabled` option from another agent mid-task; the
  change here only added the empty-org-id guard on top. Re-read
  files before editing in this shared copy.
- `pnpm install` was NOT run (node_modules already installed);
  nothing pushed (this copy has no `.git`).

## Modified Files

- `apps/mobile/src/providers/resolve-org.ts` — NEW: pure
  `resolveOrgId`.
- `apps/mobile/src/providers/__tests__/resolve-org.test.ts` — NEW: 4
  tests.
- `apps/mobile/src/providers/org-context.tsx` — NEW: `OrgProvider`
  + `useOrg()`.
- `apps/mobile/src/providers/app-providers.tsx` — mounts
  `OrgProvider` inside `QueryClientProvider`.
- `apps/mobile/src/features/sidebar-module/sidebar-api.ts` —
  `useSidebar` refuses an empty org id (`enabled` guard).
- `apps/mobile/src/features/organization-module/orgs-api.ts` —
  `useMyOrganizations` takes an optional `{ enabled }`.
- `apps/mobile/src/app/(tabs)/lib/create-actions.ts` — NEW: Create
  sheet action table + `getVisibleCreateActions`.
- `apps/mobile/src/app/(tabs)/lib/__tests__/create-actions.test.ts`
  — NEW: 4 tests.
- `apps/mobile/src/app/(tabs)/_layout.tsx` — rewritten: 5 tabs +
  central Create button + sheet + Dialog.
- `apps/mobile/src/app/(tabs)/create.tsx` — NEW: redirects home.
- `apps/mobile/src/app/(tabs)/purchases.tsx` — NEW: Phase 3
  EmptyState + button to More.
- `apps/mobile/src/app/(tabs)/more.tsx` — NEW: thin wrapper over
  `MoreScreen`.
- `apps/mobile/src/app/(tabs)/settings.tsx` — DELETED.
- `apps/mobile/TODO.md` — this section appended.

## Verification

- Typecheck: `cd apps/mobile &&
  NODE_OPTIONS=--max-old-space-size=2048 ./node_modules/.bin/tsc
  --noEmit` — exit 0, no errors (2026-12-01 ~13:44). One error
  introduced along the way (wrong relative import depth in
  `lib/create-actions.ts`) was fixed; re-run clean.
- New unit tests: `EXPO_PUBLIC_API_URL=http://localhost:3000/api
  ./node_modules/.bin/vitest run
  src/app/\(tabs\)/lib/__tests__/create-actions.test.ts
  src/providers/__tests__/resolve-org.test.ts` — 2 files, 8/8 tests
  passed (2026-12-01 13:44).
- Full suite: same env, `vitest run` — 10 files, 85 tests, all
  passed (2026-12-01 13:44), including the More/Home agents' new
  tests.
- No live-server or on-device verification (no running server, no
  emulator in this session): the raised Create button, tab tints,
  sheet/dialog rendering and RTL tab bar are typechecked but not
  seen running. The sidebar/org queries cannot succeed until auth
  is wired (`useSession()` returns null in the scaffold).

## Next Steps

1. Phase 3: build the five create screens as real routes, then wire
   them in `handleActionPress` in `(tabs)/_layout.tsx`.
2. Align `MoreScreen`'s org selection with `useOrg()` (see Pending).
3. Contracts: `more` + `navigation.*` locale keys; drop the
   English-default fallbacks.
4. On-device check of the raised Create button + RTL tab bar once a
   dev build exists.

## Integration — org context wiring (coordinator, 2026-12-01 13:50)

- [x] Wired MoreScreen and DashboardView to the shared `useOrg()` provider (was: each kept local org state, so switching org in More did not move Home/Create sheet) — completed: 2026-12-01 13:50
- [x] Extended `OrgContextValue` with `isError` + `refetch` so screens can show org-list errors and retry — completed: 2026-12-01 13:50
- [x] Full verification after integration: mobile `tsc --noEmit` exit 0; full mobile vitest 10 files / 85 tests pass — completed: 2026-12-01 13:50

### Decisions and Notes
- `DashboardView` keeps its `orgId` route prop (organization/[orgId] route) winning over the provider; with no prop (tabs Home) the provider selection is used.
- `settings.tsx` tab deleted by the shell agent (settings live in More now); the deletion is part of this push.

## CI fix — @avuny/i18n exports pointed at src (coordinator, 2026-12-01 13:58)

- [x] Fixed red `Typecheck & build` on PR #439: Metro cannot resolve `./locales.js` from `packages/i18n/src/index.ts` (it tries `locales.js.<ext>`, never `locales.ts`); the redesign was the first mobile code to import `@avuny/i18n`, exposing the latent failure — completed: 2026-12-01 13:58
- [x] Fix: `packages/i18n/package.json` exports `.` now points at `./dist/index.js` + `./dist/index.d.ts`, matching `@avuny/contracts`/`@avuny/utils`. Turbo `typecheck`/`build` already depend on `^build`, so dist exists before any consumer builds. Extensionless `./locales` was rejected: repo tsconfig is NodeNext, which requires the `.js` extension — completed: 2026-12-01 13:58
- [x] Verified after fix: `turbo run typecheck build --filter=@avuny/books-mobile` 6/6 (expo export completes), mobile vitest 85/85, server `tsc --noEmit` exit 0 — completed: 2026-12-01 13:58

---

# Mobile Redesign — Phase 3 Module Migration TODO (apps/mobile)

Branch `feat/mobile-redesign`, PR #439 → dev. Phase 2 (design system + shell) done; this phase migrates core modules into it. Four parallel agents own disjoint feature dirs; coordinator (parent) owns route wiring, i18n namespace wiring, central TODO, push + CI.

## Pending

- [x] Inventory: real item list/detail/create; warehouses; adjustments; transfers (if server supports); stock-movement read view — done 2026-12-01 14:26
- [x] Sales: customers (party), sales orders, invoices, receipts (customer payments); quotations only if a backend module exists — done by agent 2026-12-01 14:26 (no quotation module exists), awaiting coordinator route wiring
- [x] Purchases: vendors (via party API), purchase orders, vendor bills, vendor payments, purchase receipts — done by agent 2026-12-01 14:24, awaiting coordinator route wiring
- [x] Accounting: banking/cash, chart of accounts, journal entries, financial reports (read-first) — done by agent 2026-12-01 14:19, awaiting coordinator route wiring
- [x] Coordinator: wire new screens into tabs + More navigation, expo export, push, keep CI green — routes wired 2026-12-01 14:35 (50 route files); mobile tsc clean, 286/286 tests pass, expo export (iOS) bundles 2264 modules; pushed 2026-12-01 14:52 as 5 commits (inventory 3c97caf, sales 43eb813, purchases 7dbb856, accounting 40f4f51, coordinator bdf21c8), head bdf21c8, PR #439 469 files; CI: Tests workflow success on bdf21c8 (all 4 jobs) + CI&Deploy verify (Typecheck & build) success via manual dispatch — the API push did not auto-trigger PR runs, and the dispatch-run Deploy job failure is an artifact (deploy is skipped on PR events); i18n namespace wiring deferred — missing keys are contracts locale additions, listed in per-module TODOs

## In Progress

- [x] Inventory agent — completed: 2026-12-01 14:26 (items, warehouses, adjustments, transfers — transfers ARE implemented server-side, repo note was stale — stock movements; 54/54 module tests pass)
- [x] Sales agent — completed: 2026-12-01 14:26 (46 files: party-module, sales orders/invoices/deliveries, customer payments; 61/61 module tests pass; zero tsc errors in own files; gaps: NO quotation module exists, invoice/payment lists have no pagination/search, payment-capture promotion broken for ordinary online-created invoices — server gap SYNC_ENTITY_NOT_FOUND, needs server fix)
- [x] Purchases agent — completed: 2026-12-01 14:24 (58 new files: vendor-bill incl. vendors screens, purchase-order, vendor-payment, purchase-receipt, purchase-return stretch; 48/48 module tests pass; zero tsc errors in own files; gaps: no Purchases entity sync-writable so online-only, no global receipt/return list endpoints, vendors duplicated in vendor-bill-module until party-module lands)
- [x] Accounting agent — completed: 2026-12-01 14:19 (28 new files, 38/38 module tests pass; gaps: client.ts has no PATCH/DELETE, journal/account not sync-writable so online-only, periods/mappings/opening balances deferred; t() fallbacks listed for contracts locale follow-up)

## Completed

(Phase 3 items below)

## Decisions and Notes

- Agents own only their feature dirs; shared files (routes, More, i18n resources, design system, central TODO) belong to the coordinator.
- No fake data, no invented endpoints; gaps documented in per-module TODO.md files.

---

# Mobile Redesign — Phase 4 workstream C: Notifications shell + pending-tasks/low-stock gap verification

Branch `feat/mobile-redesign`, PR #439 → dev. Verified live against the repo on 2026-12-01 15:04+ EET; nothing below is assumed. Do NOT build new server endpoints — that is backend product work needing the user's decision.

## Completed

- [x] Search contracts + server for notification/inbox/unread/alert/approval/task endpoints — completed: 2026-12-01 15:06
- [x] Notifications screen: honest empty state, no badge, no fabricated events; reachable from the Home header bell — completed: 2026-12-01 15:08
- [x] Pending tasks/approvals + low-stock: verified already wired via the dashboard attention widget (no new wiring) — completed: 2026-12-01 15:06
- [x] Verify Phase 3 notes: sales-invoice + customer-payment lists really lack pagination/search — completed: 2026-12-01 15:06
- [x] Consolidated "Phase 4 backend gaps" section below — completed: 2026-12-01 15:09

## Search results (verified live)

- **No user notifications backend exists.** No inbox endpoint, no unread count, no mark-as-read, no push. Grep for `notification|inbox|unread|alert|approval|task` across `packages/contracts/src` + `apps/server/src` finds only:
  - `packages/contracts/src/platform-admin/notifications.ts` — notification *templates + log* for the platform back office (A6-03, PLATFORM-ADMIN-SPEC 7.3). Not a per-user org inbox; no routes under `apps/platform-server/src` consume it as an inbox.
  - `packages/contracts/src/user/locales/{en,ar}.json` `menu.notifications` — a label only ("Notifications" / "الإشعارات").
  - `packages/contracts/src/organization-invitation/schemas.ts` + `apps/server/src/api/modules/organization-invitation/hono-routes/my-invitation-list.route.ts` — `GET /me/invitations` (`listMyInvitations`), the invitee's inbox of *organization invitations*. Real, but invitations only — not a notifications inbox, so it is NOT shown on the notifications screen.
  - `apps/server/src/api/modules/messaging/` — outbound invitation delivery (email/WhatsApp); send-only, no inbox.
  - Everything else is false positives (`IMPORT_FILE_UNREADABLE`, "Proof unreadable").
- **Pending tasks / approvals + low-stock ARE already wired** via the dashboard attention widget — no new work needed:
  - `GET /dashboard/organizations/{orgId}/layout` (`getDashboardLayout`) + `GET /dashboard/organizations/{orgId}/widgets/{widgetId}` (`getDashboardWidget`), `apps/server/src/api/modules/dashboard/hono-routes/`.
  - Attention rows (`apps/server/src/api/modules/dashboard/dashboard.attention.ts`, `AttentionKey`): `draft_sales_invoices`, `draft_vendor_bills`, `draft_purchase_receipts`, `draft_sales_deliveries`, `purchase_orders_to_receive`, `open_accounting_periods`, `overdue_receivables`, `overdue_payables`, `receipts_not_billed`, and `items_below_reorder` (low stock — items below reorder point; needs `read:item` + `read:stock-movement`).
  - Mobile already fetches and renders it: `apps/mobile/src/features/dashboard-module/index.tsx` (`attention` case, `normalizeAttention`) + `dashboard-view.tsx` attention section, labels from `dashboard:ui.attentionRows.*`. Note: `receipts_not_billed` is not built yet server-side (see `dashboard.attention.ts` header comment — needs the vendor-bill billed-quantity rule).
  - Related but NOT wired to Home: CRM follow-up tasks exist — `GET /organizations/{orgId}/crm/activities` (`activityList`) + `GET .../reports/follow-ups` (`activityFollowUpsReport`), `apps/server/src/api/modules/activity/hono-routes/`. CRM-scoped tasks, not approvals; a future Home "tasks" section could use them, but that is a product decision, not this workstream.
- **Activity-log HTTP routes do NOT exist** (gap 2 below): service + contracts exist, no routes.
- **Sales-invoice + customer-payment lists really lack pagination/search** (verified, gaps 4–5 below): query is `{ status?, partyId? }` only; service returns every matching row (`items` only, no `page`/`total`).

## What shipped (notifications UI)

- `apps/mobile/src/features/notifications-module/notifications-view.tsx` (NEW, pure view) + `index.tsx` (NEW, container): `Screen` + `AppHeader` + design-system `EmptyState` with title `user:menu.notifications` and description `user:notifications.unavailable`. No list, no badge, no fabricated events.
- `apps/mobile/src/app/notifications.tsx` (NEW, thin route) + `Stack.Screen name="notifications"` in `apps/mobile/src/app/_layout.tsx`.
- Home header bell in `apps/mobile/src/features/dashboard-module/dashboard-view.tsx` (+ `copy.notificationsLabel`, `onOpenNotifications` prop): drawn bell (Views, `bg-foreground` token, no icon dependency, no emoji), `testID="home-notifications-button"`, NO badge. Container (`dashboard-module/index.tsx`) passes `onOpenNotifications` through; both Home routes wire it to `router.push('/notifications')`: `apps/mobile/src/app/(tabs)/index.tsx`, `apps/mobile/src/app/organization/[orgId]/index.tsx`.
- Copy: title reuses existing `user:menu.notifications`; back label reuses existing `item:create.steps.back` ("Back" / "رجوع"); the only new strings are `user:notifications.unavailable` — "Notifications are not available yet." / "الإشعارات غير متاحة بعد." — added to `packages/contracts/src/user/locales/{en,ar}.json` (en/ar parity verified) + new parity test `packages/contracts/src/user/locales.test.ts`. Contracts `dist/` rebuilt locally (`tsc -p tsconfig.build.json`, exit 0; `src/index.ts` + `package.json` unchanged — no barrel regeneration needed, no module added). No new dependencies, no permission/costing code touched, Uniwind tokens only, RTL-safe (flex-row flips; bell is non-directional).

## Phase 4 backend gaps (consolidated — needs the user's decision, do NOT build without it)

Suggested shapes below are PROPOSALS, not existing contracts. Nothing here is implemented.

### Gap 1 — User notifications inbox (no backend at all)

- **Endpoint needed:** `GET /me/notifications` (cursor-paginated list) + `GET /me/notifications/unread-count` + `POST /me/notifications/{id}/read` + `POST /me/notifications/read-all`. Optional later: push delivery, per-type preferences.
- **Suggested contract shape (new module `packages/contracts/src/notification/`):** `NotificationDto { id: uuid, type: string (enum, e.g. `invoice.overdue` / `stock.low` / `invitation.received` / `approval.requested`), titleKey/bodyKey or title/body strings, resourceType?, resourceId?, orgId?, isRead: boolean, createdAt: datetime }`; `NotificationOffsetListQuery { page, pageSize, unreadOnly? }` / `NotificationOffsetListResponse { items, page, pageSize, total, unreadCount }` (follow the `activity-log` offset-list naming in `packages/contracts/src/activity-log/schemas.ts`).
- **Owning server module:** new `apps/server/src/api/modules/notification/` (service + repository + hono-routes, one file per endpoint; permission: authenticated user, tenant-scoped by JWT). Needs product decisions first: which events create a notification, retention, delivery channels (in-app only vs email/WhatsApp via the existing `messaging` module), and whether org invitations (`GET /me/invitations`, `listMyInvitations`) feed it.
- **Mobile when it lands:** `notifications-module` container gains the list query; view gains rows, unread/read state, mark-as-read, tap-through to the resource; the Home bell gains a REAL badge from `unread-count` only.

### Gap 2 — Activity-log HTTP routes (service + contracts exist, no routes)

- **Endpoint needed:** `GET /organizations/{orgId}/activity-log` (paginated, filterable).
- **Contract shape — ALREADY EXISTS, nothing to invent:** `ActivityLogOffsetListQuery` / `ActivityLogOffsetListResponse` in `packages/contracts/src/activity-log/schemas.ts` (`page`, `pageSize`, `action`, `resource`, `resourceId`, `actorId`, date range). Service `list()` already implemented in `apps/server/src/api/modules/activity-log/activity-log.service.ts` (permission `read:activity-log`).
- **Owning server module:** `apps/server/src/api/modules/activity-log/` — add `hono-routes/` (one route file, e.g. `list-activity-log.route.ts`, registered in the module index + API mount) following the canonical module pattern. No contracts or service work needed.
- **Mobile when it lands:** the Home `recent_activity` feed can gain a full paginated "view all activity" screen instead of the server-capped 10 rows (see gap 3).

### Gap 3 — Paginated activity feed (Home shows the server-capped `recent_activity` widget only)

- **Endpoint needed:** either cursor/page params on the existing widget — `GET /dashboard/organizations/{orgId}/widgets/recent_activity?page=&pageSize=` — or a dedicated `GET /organizations/{orgId}/activity-feed`. Prefer reusing gap 2's activity-log endpoint if its shape fits the feed; otherwise this is a separate dashboard decision.
- **Suggested contract shape:** reuse `ActivityLogDto` from `packages/contracts/src/activity-log/` if gap 2 lands; else extend `RecentActivity` widget data in `packages/contracts/src/dashboard/` with `page`/`pageSize`/`total`.
- **Owning server module:** `apps/server/src/api/modules/dashboard/` (widget handler) or `activity-log` (if gap 2 covers it).
- **Mobile when it lands:** "view all activity" link on Home + paginated feed screen; today the feed IS the widget, capped at 10 rows by the server (`dashboard-view.tsx` documents this).

### Gap 4 — Sales-invoice list has no pagination/search (verified)

- **Endpoint:** `GET /organizations/{orgId}/sales-invoices` (`listSalesInvoices`), `apps/server/src/api/modules/sales-invoice/hono-routes/list-sales-invoices.route.ts`. Query today is inline `z.object({ status: SalesInvoiceStatusSchema.optional(), partyId: z.string().uuid().optional() })` — no `page`/`pageSize`/`search`, no contracts query schema at all. Service `list()` (`sales-invoice.service.ts:314`) returns `{ items }` for every matching row; filter type `SalesInvoiceListFilter` lives server-side only (`sales-invoice.types.ts:47`).
- **Suggested contract shape:** `ListSalesInvoicesQuerySchema` in `packages/contracts/src/sales-invoice/schemas.ts` (`page`/`pageSize` via `z.coerce.number()` with defaults/max from constants, optional `search`, keep `status`/`partyId`); response `{ items, page, pageSize, total }`. Route query moves to the contracts schema (contracts-first).
- **Owning server module:** `apps/server/src/api/modules/sales-invoice/` (route + service `list` + repository `list`).
- **Mobile when it lands:** invoice list screen gains real pagination + search; today it loads the whole filtered set.

### Gap 5 — Customer-payment list has no pagination/search (verified)

- **Endpoint:** `GET /organizations/{orgId}/customer-payments` (`listCustomerPayments`), `apps/server/src/api/modules/customer-payment/hono-routes/list-customer-payments.route.ts`. Same shape as gap 4: query is inline `z.object({ status: CustomerPaymentStatusSchema.optional(), partyId: z.string().uuid().optional() })`; service `list()` (`customer-payment.service.ts:122`) returns `{ items }` only; `CustomerPaymentListFilter` server-side only (`customer-payment.types.ts:36`).
- **Suggested contract shape:** `ListCustomerPaymentsQuerySchema` in `packages/contracts/src/customer-payment/schemas.ts`, same pagination/search pattern as gap 4.
- **Owning server module:** `apps/server/src/api/modules/customer-payment/` (route + service `list` + repository `list`).
- **Mobile when it lands:** payment list screen gains real pagination + search.

### Gap 6 — Carried forward from Phases 2–3 (not re-verified here, still open)

- **Per-key permission checks in mobile UI** (sidebar implies visibility only; server 403 still enforces) and **user profile/avatar endpoint** (Home shows org initials, never a person's name/avatar) and **Record Expense** (no expense module exists). No new evidence gathered in this workstream; see Phase 2 TODO notes and `dashboard-view.tsx` header comment.

## Modified files (this workstream)

- `packages/contracts/src/user/locales/en.json` — new `notifications.unavailable` key.
- `packages/contracts/src/user/locales/ar.json` — same key, Arabic.
- `packages/contracts/src/user/locales.test.ts` — NEW: en/ar parity + new-key guard.
- `apps/mobile/src/features/notifications-module/notifications-view.tsx` — NEW pure view.
- `apps/mobile/src/features/notifications-module/index.tsx` — NEW container.
- `apps/mobile/src/app/notifications.tsx` — NEW thin route.
- `apps/mobile/src/app/_layout.tsx` — registered `notifications` stack screen.
- `apps/mobile/src/app/(tabs)/index.tsx` — Home wires bell → `/notifications`.
- `apps/mobile/src/app/organization/[orgId]/index.tsx` — org Home wires bell → `/notifications`.
- `apps/mobile/src/features/dashboard-module/dashboard-view.tsx` — header bell (no badge) + `notificationsLabel` copy + `onOpenNotifications` prop.
- `apps/mobile/src/features/dashboard-module/index.tsx` — container passes `notificationsLabel` + `onOpenNotifications` through.
- `apps/mobile/TODO.md` — this section.
- (Build artifact, gitignored, not for the PR: `packages/contracts/dist/` rebuilt locally so mobile typecheck/tests see the new key.)

## Verification

- Mobile typecheck (`apps/mobile`: `./node_modules/.bin/tsc --noEmit`): **2 errors, both pre-existing, neither mine** — `dashboard-module/index.tsx:690` (`activityDetailHref(row, effectiveOrgId)`, `string | null` vs `string`) and `:819` (`chartData.truncated`, `boolean | undefined` vs `boolean`). Both are in activity-mapping / chart-summary code this workstream did not touch. Zero errors in any new/changed file of this workstream (notifications-module, routes, `_layout.tsx`, `dashboard-view.tsx`, header/container edits). NOTE: the shared copy is being edited concurrently by other workstreams — `lib/home.ts` and `(tabs)/lib/create-actions.ts` were modified during this window (13:07–13:08 UTC) by another agent; the failures below are theirs.
- Mobile tests (`EXPO_PUBLIC_API_URL=http://localhost:3000 ./node_modules/.bin/vitest run`): **294 passed, 4 failed — all 4 pre-existing, none mine**: `dashboard-module/__tests__/home.test.ts` (1, `visibleQuickActions`) + `app/(tabs)/lib/__tests__/create-actions.test.ts` (3, `getVisibleCreateActions`). Both test pure quick-action-visibility logic in files this workstream never touched. No test covers the new notifications screen (no pure logic to unit-test; it renders translated copy + EmptyState).
- Contracts: `tsc -p tsconfig.build.json` exit 0 (dist rebuilt; `src/index.ts` + `package.json` hash-verified unchanged). New `packages/contracts/src/user/locales.test.ts`: **2/2 pass** (`vitest run src/user/locales.test.ts`).
- Not run: `expo export` (not required by this workstream; route is a plain Stack screen, typecheck clean).

---

# Mobile Redesign — Phase 4, Workstream A: Dashboard Visualizations (apps/mobile)

Branch `feat/mobile-redesign`, PR #439 → dev. Charts built ONLY from data the
existing dashboard endpoints already return. No new dependencies, no new
endpoints/fields invented, no fake data, no contracts/server changes.

## Data inventory (verified against contracts + server, 2026-12-01)

- Endpoints: `GET /dashboard/organizations/{orgId}/layout` +
  `GET /dashboard/organizations/{orgId}/widgets/{widgetId}?range=&from=&to=&compare=`
  (contracts: `packages/contracts/src/dashboard/`; mobile normalisers already
  existed in `dashboard-api.ts` for all 14 widgets).
- The ONLY time series the backend returns is `main_chart`
  (`apps/server/src/api/modules/dashboard/dashboard.chart.ts`):
  `series[].points` are monthly `YYYY-MM` buckets, at most 12
  (`CHART_MAX_MONTHS`), `truncated` when the range held more.
- With `read:accounting` the pair is income/expenses, basis `ledger`;
  otherwise the pair is sales/purchases, basis `documents` (POSTED
  documents, ex tax). The two bases are NEVER mixed in one response.
- No daily series. No cash-flow time series: `cash_on_hand` is one
  point-in-time KPI total, `cash_breakdown` is a snapshot by account.
- Home's default widget range `this_month` returns a single monthly point,
  so the charts re-fetch `main_chart` with range `last_12_months`,
  `compare=false` (same endpoint, different range param).

## Completed

- [x] Sales-overview chart: monthly bars from the `main_chart` sales series (documents basis), last 12 months — completed: 2026-12-01 13:07
- [x] Income-and-expenses chart: grouped monthly bars from the `main_chart` income/expenses pair (ledger basis), last 12 months — completed: 2026-12-01 13:07
- [x] Purchases chart (same single-series path as sales): shown when the caller has only `read:vendor-bill`, so a vendor-only caller gets a chart instead of an empty screen — completed: 2026-12-01 13:07
- [x] Pure shaping in `lib/chart.ts` (`pickSeries`, `shapeMonthlyBars`, `planChartSections`; BigInt heights, min 3% visible bar, negatives clamp to 0 height, exact formatted values only) + 12 vitest tests in `__tests__/chart.test.ts` — completed: 2026-12-01 13:07
- [x] Dependency-free rendering: `components/monthly-bar-chart.tsx` (Views + % heights, tap-to-select month readout, legend) + `components/chart-section.tsx` (loading / error / empty / ready, retry) — completed: 2026-12-01 13:07
- [x] Wired into Home: container fetches `main_chart` a second time (`last_12_months`, enabled only when the layout includes the widget); `main_chart` text summary removed (charts own its loading/error states); retry invalidates both ranges; view renders charts after metrics — completed: 2026-12-01 13:07
- [x] Tokens: `--color-chart-1` / `--color-chart-2` added to `global.css` (light + dark) + `src/theme/tokens.ts`; no new locale keys needed (reused `dashboard:ui.widgets.*`, `ui.series.*`, `ui.none`, `ui.truncated`, `ui.error`, `ui.retry`) — completed: 2026-12-01 13:07
- [x] Verification: mobile typecheck clean (`./node_modules/.bin/tsc --noEmit`, `EXPO_PUBLIC_API_URL` set); full mobile suite 310/310 pass (incl. 12 new chart tests) — completed: 2026-12-01 13:11
- [x] One-token fix to concurrent agent's in-flight line: `activityDetailHref(row, effectiveOrgId!)` in `index.tsx` (early return at the top of the component guarantees non-null; TS cannot narrow inside the `pushReadySlot` function declaration) — completed: 2026-12-01 13:10

## Blocked — cash-flow-overview chart NOT built (do not build until the backend exposes it)

- [ ] Gap 1 — no cash-flow time series exists. `main_chart` income/expenses is accrual P&L (ledger) or POSTED-documents ex-tax, NOT cash in/out; `cash_on_hand` is a point-in-time total and `cash_breakdown` is a snapshot by account. Presenting income-vs-expenses as "cash flow" would mislead, so no cash-flow chart was built. Needed: a new dashboard widget (e.g. `cash_flow`) in `packages/contracts/src/dashboard/` (`widgets.ts` spec + `schemas.ts` series shape: monthly `{ month, cashIn, cashOut }` points, org currency, basis `cash`), a server handler in `apps/server/src/api/modules/dashboard/` reading actual cash movements (customer/vendor payments + journal cash lines), widget size + permissions (likely `read:accounting`), and `en`/`ar` locale keys. Server module owner decides the cash-movement source; do not derive it from invoice totals on the phone.
- [ ] Gap 2 — sales-overview is invisible to accounting callers. `main_chart` returns the ledger pair whenever the caller holds `read:accounting`, so the sales series is absent for exactly the users most likely to want a sales chart. Needed (server + contracts decision): return the sales series alongside the ledger pair (contract change: `series` may mix bases), or a separate sales-trend widget.
- [ ] Gap 3 — no daily granularity. Points are monthly only, max 12 (`CHART_MAX_MONTHS` in `dashboard.chart.ts`); a daily sales-overview needs a new series shape (daily buckets, capped range) in contracts + server.

## Pending / follow-ups (not this workstream)

- [ ] Range picker for the charts (mobile Home has no range UI; web has `dashboard:ui.range`). Charts are fixed to `last_12_months` for now.
- [ ] Visual check on a real device / Expo dev build in LTR + RTL (bar layout, % heights, Arabic month labels) — typecheck + vitest only were run here.
- [ ] Cash-breakdown as a horizontal share bar (data exists: `cash_breakdown` accounts + `sharePercent` in `dashboard-api.ts`) — optional, left as the existing text summary.

## Decisions and Notes

- Charts replace the `main_chart` text summary rather than duplicating it: the chart readout shows the selected (latest) month's exact values, and the section owns loading/error/empty states.
- RTL: bar columns are `flex-row`, which React Native flips automatically (chronological right-to-left in Arabic); month labels come from `Intl` in the container locale.
- Concurrent-editing note: this shared working copy was being edited by other workstreams during this window (activity-feed `openable` rows, notifications, quick-action changes in `lib/home.ts`). At 13:08 UTC typecheck showed 3 errors and the suite 3 failures, all in code this workstream never touched; by 13:11 UTC typecheck was clean and the suite 310/310 — the other agents fixed their in-flight work. One pre-existing failure seen mid-window (`home.test.ts` `visibleQuickActions`, `create_invoice` removed from `QUICK_ACTION_ORDER`/`QUICK_ACTION_MODULES` while the test still expected it) resolved itself the same way.

# Mobile Redesign — Phase 4 workstream B: Activity feed + contextual actions

## Task Overview

Wire the Home activity feed to real detail screens and wire every
Create-sheet / Home quick action and per-record contextual action to
a real Phase 3 flow. No new dependencies, no permission/costing code,
no invented endpoints/fields, no fake data, Uniwind only, i18n via
contracts locales, en/ar RTL, light/dark via tokens.

## Pending

(none — workstream complete; gaps below are follow-ups for other
workstreams, not this one)

## In Progress

(none — workstream complete)

## Completed

- [x] Activity feed tap-through: `src/features/dashboard-module/lib/activity-feed.ts` (NEW, pure) — `activityDetailHref(row, orgId)` resolves 3 of the 6 `recent_activity` types to real detail routes (sales_invoice, vendor_bill, vendor_payment) and returns `null` for the other 3 (customer_payment: no detail route; purchase_receipt / sales_delivery: detail routes are nested under a parent order id the row does not carry) — completed: 2026-12-01 15:05
- [x] Feed list component: `src/features/dashboard-module/activity-feed-list.tsx` (NEW, pure view) — grouped sections, rows pressable only when `openable` (no tap affordance otherwise), pagination-ready `hasMore` / `isLoadingMore` / `onLoadMore` / `loadMoreLabel` interface — completed: 2026-12-01 15:05
- [x] Home wiring: `dashboard-view.tsx` (uses `ActivityFeedList`, `openable` on `HomeActivityRow`, pagination props on the activity slot) + `dashboard-module/index.tsx` (container computes `openable` via `activityDetailHref`, passes `widgetFeedPage()` — `hasMore: false`, no Load More control renders) + both Home routes (`app/(tabs)/index.tsx`, `app/organization/[orgId]/index.tsx` — `onAction`/`onOpenActivity` navigate via `quickActionHref`/`activityDetailHref`, null does nothing) — completed: 2026-12-01 15:10
- [x] Quick actions: `lib/home.ts` — removed `create_invoice` (no standalone invoice-create flow exists anywhere; see gaps), added `quickActionHref` for the 6 remaining actions — completed: 2026-12-01 15:05
- [x] Create sheet: `app/(tabs)/lib/create-actions.ts` — removed `new-invoice`, added `createActionHref` for the 4 remaining actions; `app/(tabs)/_layout.tsx` — taps now `router.push` the real create screen, Phase 3 "not built yet" Dialog deleted, no-org tap does nothing (sheet stays open) — completed: 2026-12-01 15:10
- [x] Record-payment prefill: `customer-payment-module/forms/record-payment-form.tsx` — new `initialPartyId` / `initialInvoiceId` props; invoice fetch seeds party/outstanding/currency/full amount once; prefilled party/invoice prepended as synthetic selector options (pickers are first-page-only, so without this the selector would show the placeholder while the value was set); `app/organization/[orgId]/customer-payments/record.tsx` reads `partyId`/`invoiceId` params — completed: 2026-12-01 15:15
- [x] Vendor-payment prefill display: `vendor-payment-module/forms/record-vendor-payment-form.tsx` — `initialVendorId` now fetches the vendor and prepends a synthetic option (options load the first 50 only); `app/organization/[orgId]/vendor-payments/record.tsx` reads `vendorId` param — completed: 2026-12-01 15:20
- [x] Contextual actions on details: sales-invoice details "Record payment" (POSTED + outstanding > 0 only, prefilled via `?invoiceId=`); customer details "Record payment" (active CUSTOMER role only, prefilled via `?partyId=`); vendor details "Record payment" (≥1 POSTED bill with outstanding > 0, prefilled via `?vendorId=`); item details "New adjustment" (opens the adjustment create screen; the form has no item prefill — see gaps); routes wired in `sales-invoices/[invoiceId].tsx`, `customers/[partyId].tsx`, `vendors/[vendorId].tsx`, `items/[itemId].tsx` — completed: 2026-12-01 15:25
- [x] Tests: `dashboard-module/__tests__/activity-feed.test.ts` (NEW, 6 tests — href mapping for all 6 types + unknown + no-org + encoding, `widgetFeedPage`); `home.test.ts` updated (create_invoice removed, `quickActionHref` tests); `create-actions.test.ts` updated (new-invoice removed, `createActionHref` tests) — completed: 2026-12-01 15:30
- [x] Verification: mobile typecheck clean; targeted tests 27/27; full suite 40 files / 310 tests pass — completed: 2026-12-01 15:35

## Decisions and Notes

- **Feed verification (contracts-first):** `recent_activity` rows are the last POSTED documents only, 6 types, `ACTIVITY_LIMIT = 10` (`apps/server/src/api/modules/dashboard/dashboard.activity.ts`); the widget endpoint takes only `range`/`from`/`to`/`compare` — no pagination param, no feed endpoint. Grouping Today / Yesterday / Earlier already existed in `lib/home.ts` (`groupActivityRows`, tested); this workstream kept it and added tap-through + the pagination-ready interface.
- **No dead links, by construction:** `openable` is computed from the same resolver the routes navigate by, so a row is pressable exactly when its tap navigates somewhere real. Non-openable rows render as plain `ActivityFeedItem`s with no `Pressable` wrapper.
- **"New invoice" removed, not faked:** `POST /sales-invoices` exists on the server (`create-sales-invoice.route.ts`), but neither web nor mobile has a standalone create screen — web creates invoices only from a POSTED delivery (`CreateInvoiceFromDeliveryDialog`, `POST /sales-invoices/from-delivery`). Building a standalone invoice form is a module build, not a fix; the action was removed from the sheet and the Home quick actions and documented as a gap below.
- **Record-payment gating mirrors the vendor-bill pattern:** the bill details screen already had `onRecordPayment` + `onOpenPayment` wired; the invoice/customer/vendor actions copy it, each gated on the condition the flow can actually accept (POSTED + outstanding > 0; active CUSTOMER role; ≥1 payable bill).
- **Vendor "Record payment" label:** `vendor-bill:ui.payDialog.open` has no entry in the vendor-bill locale (the vendor-payment namespace has no `ui` section at all), so it renders the `'Record payment'` fallback in both languages — same as the bill details screen already did. A contracts key is the follow-up (gap below), not a hard-coded string invented here.
- **Item "New adjustment" has no item prefill:** `CreateInventoryAdjustment` takes only `orgId`/`onSuccess`; the user picks the item in the form. A follow-up can add `initialItemId` to the form and pass it from the route.
- **Shared-copy note:** Phase 4 workstream A (charts + notifications) was editing `dashboard-view.tsx`, `dashboard-module/index.tsx` and both Home routes concurrently in the same copy. Its changes were preserved (charts, notifications bell, `onOpenNotifications` wiring); this workstream's edits were applied on top of its current file state. Its TODO section notes typecheck/test failures at ~13:07 UTC in `lib/home.ts` / `create-actions.ts` — those were this workstream's mid-edit states (quick-action removal before the tests were updated); the final run below is clean.

## Gaps documented (not built — no backend flow, or a follow-up build)

- **Standalone invoice create:** no mobile or web screen; invoices are created from a POSTED delivery only. Needs a create-invoice form (or a mobile from-delivery dialog, mirroring web's `CreateInvoiceFromDeliveryDialog` + `POST /sales-invoices/from-delivery`). Until then there is no "New invoice" action anywhere on mobile.
- **Create invoice from a delivery on mobile:** backend exists (`POST /sales-invoices/from-delivery`); mobile sales-delivery details has no such action. Needs a dialog + mutation + the "sell and collect" receipt flow if wanted.
- **Activity tap-through for 3 types:** `customer_payment` needs a customer-payment detail route (none exists — only list + record); `purchase_receipt` / `sales_delivery` need either a flat detail route or the parent `orderId` on the activity row (server `dashboard.activity.ts` would have to return it). Until then those rows are intentionally not tappable.
- **Paginated activity feed:** no feed endpoint exists; `ActivityFeedPage` / `ActivityFeedList` are ready for one, but `hasMore` is false and no "view all" link renders. A contracts key for the Load More label is also missing (no `loadMore` key in any books-app contracts locale — only `platform-admin` has one).
- **Create delivery from a sales order:** mobile has no create-delivery form; order details offers delivery tap-through only. Web creates deliveries from the order; the mobile flow is a follow-up.
- **Item prefill on the adjustment create form:** `CreateInventoryAdjustment` has no `initialItemId`; the item-details "New adjustment" button opens the blank form.
- **Vendor "Record payment" i18n:** `vendor-bill:ui.payDialog.open` (and the whole `vendor-payment:ui` section) has no contracts entry; the label renders the English fallback in Arabic too.

## Modified files (this workstream)

- `apps/mobile/src/features/dashboard-module/lib/activity-feed.ts` — NEW: `activityDetailHref`, `ActivityFeedPage`, `widgetFeedPage`.
- `apps/mobile/src/features/dashboard-module/activity-feed-list.tsx` — NEW pure view.
- `apps/mobile/src/features/dashboard-module/dashboard-view.tsx` — `ActivityFeedList`, `openable`, pagination props.
- `apps/mobile/src/features/dashboard-module/index.tsx` — container: `openable` + `widgetFeedPage()`, `create_invoice` label case removed, `ActivityFeedList` + `lib/activity-feed` exports.
- `apps/mobile/src/features/dashboard-module/lib/home.ts` — `create_invoice` removed, `quickActionHref` added.
- `apps/mobile/src/features/dashboard-module/__tests__/activity-feed.test.ts` — NEW: 6 tests.
- `apps/mobile/src/features/dashboard-module/__tests__/home.test.ts` — updated expectations + `quickActionHref` tests.
- `apps/mobile/src/app/(tabs)/index.tsx` — Home wires `onAction`/`onOpenActivity`.
- `apps/mobile/src/app/organization/[orgId]/index.tsx` — org Home wires `onAction`/`onOpenActivity`.
- `apps/mobile/src/app/(tabs)/_layout.tsx` — Create sheet navigates; Phase 3 Dialog deleted.
- `apps/mobile/src/app/(tabs)/lib/create-actions.ts` — `new-invoice` removed, `createActionHref` added.
- `apps/mobile/src/app/(tabs)/lib/__tests__/create-actions.test.ts` — updated expectations + `createActionHref` tests.
- `apps/mobile/src/features/customer-payment-module/forms/record-payment-form.tsx` — `initialPartyId`/`initialInvoiceId` prefill + synthetic options.
- `apps/mobile/src/app/organization/[orgId]/customer-payments/record.tsx` — reads `partyId`/`invoiceId`.
- `apps/mobile/src/features/vendor-payment-module/forms/record-vendor-payment-form.tsx` — prefilled-vendor synthetic option.
- `apps/mobile/src/app/organization/[orgId]/vendor-payments/record.tsx` — reads `vendorId`.
- `apps/mobile/src/features/sales-invoice-module/details/sales-invoice-details.tsx` — "Record payment" action (gated).
- `apps/mobile/src/app/organization/[orgId]/sales-invoices/[invoiceId].tsx` — wires it.
- `apps/mobile/src/features/party-module/details/party-details.tsx` — "Record payment" action (CUSTOMER role only).
- `apps/mobile/src/app/organization/[orgId]/customers/[partyId].tsx` — wires it.
- `apps/mobile/src/features/vendor-bill-module/vendors/vendor-details.tsx` + `vendor-details-view.tsx` — "Record payment" action (payable-bill gate).
- `apps/mobile/src/app/organization/[orgId]/vendors/[vendorId].tsx` — wires it.
- `apps/mobile/src/features/item-module/details/item-details.tsx` + `item-details-view.tsx` — "New adjustment" action.
- `apps/mobile/src/app/organization/[orgId]/items/[itemId].tsx` — wires it.
- `apps/mobile/TODO.md` — this section.

## Verification

- Mobile typecheck (`apps/mobile`: `./node_modules/.bin/tsc --noEmit`): **exit 0, clean**.
- Targeted tests (`EXPO_PUBLIC_API_URL=http://localhost:3000 ./node_modules/.bin/vitest run src/features/dashboard-module/__tests__/activity-feed.test.ts src/features/dashboard-module/__tests__/home.test.ts "src/app/(tabs)/lib/__tests__/create-actions.test.ts"`): **3 files, 27/27 pass** (6 new activity-feed, 14 home, 7 create-actions).
- Full mobile suite (`EXPO_PUBLIC_API_URL=http://localhost:3000 ./node_modules/.bin/vitest run`): **40 files, 310/310 pass**.
- Not run: `expo export`, lint (no eslint config in apps/mobile — pre-existing), any on-device check.

# Mobile Redesign — Phase 5 QA: navigation gating, permissions, dead-end taps (apps/mobile)

## Task Overview

Phase 5 QA fix agent (`qa-phase5/03-navigation-permissions-states.md`): per-key
permission gating via the existing `GET /roles/me/organizations/{orgId}/permissions`
endpoint, hide inert More-launcher rows, non-tappable activity-feed rows, orphan
screens into the More launcher, sign-out + org-switch pending-outbox guards,
dirty-form back guard, Create-sheet fail-closed. Do NOT push/merge/rebase —
report changed files; the coordinator pushes. Do not touch files outside scope
(i18n/contracts locales, forms internals, error mapping belong to other agents).

## Completed

- [x] Fix 1 — permissions module: `src/features/permissions-module/` (NEW) — `permissions-api.ts` (`useMyPermissions`, TanStack Query, key `['my-permissions', orgId]`, 60s staleTime), `lib/permissions.ts` (`hasPermission` fail-closed on missing snapshot + malformed keys, `permissionKeyFor` from `PERMISSION_CATALOG`, `hasModulePermission`, `canReadModule`, `canCreateModule`), `__tests__/permissions.test.ts` 11/11 pass — completed: 2026-12-01 14:05
- [x] Fix 1a/1b/1c — Create sheet, Home quick actions, More launcher gated per-key (fail closed); More navigation fails OPEN for readable modules (sidebar is already server-filtered) — completed: 2026-12-01 14:05
- [x] Fix 1d — 11 list routes gated (`create:item`, `create:sales-order`, `create:vendor-bill`, `create:customer`, `create:purchase-order`, `create:customer-payment`, `create:vendor-payment`, `create:inventory-adjustment`, `create:inventory-transfer`, `create:accounting` x2) + list view/container fixes so `undefined` hides the header Create button (purchase-order, vendor-bill, vendor-payment, accounts, journal views/containers) — completed: 2026-12-01 14:05
- [x] Fix 1d (detail actions) — journal detail `canPost`/`canReverse` ANDed with `create:accounting`/`update:accounting`; adjustment details `onConfirm`/`onCancel` ANDed with `confirm:`/`cancel:inventory-adjustment` (DRAFT only); transfer details all six lifecycle flags + callbacks ANDed with `dispatch:`/`receive:`/`return:`/`close_short:`/`reverse:`/`cancel:inventory-transfer` — completed: 2026-12-01 14:10
- [x] Fix 2 — inert More modules hidden: `src/features/more-module/lib/launcher.ts` (NEW, `filterLauncherSections`, `MOBILE_MODULE_DESTINATIONS`, `ACCOUNTING_SUB_ROWS`) + `__tests__/launcher.test.ts` 5/5 pass; 14 unmapped modules hidden, definitions untouched — completed: 2026-12-01 14:05
- [x] Fix 3 — activity-feed inert rows render without a chevron / non-tappable (`ActivityFeedItem showChevron`); no routes invented — completed: 2026-12-01 14:05
- [x] Fix 4 — orphan screens (banking, journal-entries list, reports) added to the More launcher as accounting sub-rows gated on `read:accounting` — completed: 2026-12-01 14:05
- [x] Fix 5 — sign-out guard wired: route `onSignOut` calls `signOut()` (clears in-memory bearer + SecureStore `avuny.accessToken`) then `router.replace('/(auth)/sign-in')`; blocking Dialog in more-screen unchanged — completed: 2026-12-01 14:05
- [x] Fix 6 — org-switch guard on both paths (More + Dashboard): warn + confirm Dialog reusing `hasPendingOutbox()` + new `getOrgSwitchWarning()` in `lib/sync/signout.ts` — completed: 2026-12-01 14:05
- [x] Fix 7 — dirty-form back guard: `src/lib/navigation/use-dirty-back-guard.ts` (NEW, `beforeRemove` + `Alert.alert`, covers Android hardware back + header back); applied to all 12 create/record forms — RHF forms via `formState.isDirty` (item, inventory-adjustment, inventory-transfer; labels via copy), local-state forms via per-form dirtiness vs empty/initial defaults (party, sales-order, vendor-bill, purchase-order, customer-payment, vendor-payment, account, journal, purchase-return; labels via `t('common:unsavedChanges.…')` with fallbacks) — completed: 2026-12-01 14:15
- [x] Fix 8 — Create sheet fail-closed: shows actions only when the sidebar confirms them, else error/empty state with retry (`ErrorState`); consistent with quick actions — completed: 2026-12-01 14:05
- [x] sidebar-api cleanup: removed dead `sidebarImpliesCreate` (superseded by per-key gating; its doc carried the stale "no my permissions endpoint exists" claim) + updated `sidebar-api.test.ts`; kept `sidebarHasOption` as the honest visibility predicate — completed: 2026-12-01 14:12
- [x] Verification: mobile typecheck clean (direct `./node_modules/.bin/tsc --noEmit`, exit 0, twice identical); full vitest suite 52 files / 379 tests pass — completed: 2026-12-01 14:22

## Decisions and Notes

- Gating fails CLOSED everywhere for creates (Create sheet, quick actions, list Create buttons, in-screen mutating actions) when the permission snapshot can't load; More-launcher navigation fails OPEN for readable modules because the sidebar response is already server-filtered by permission.
- `hasPermission` fails closed on missing snapshot and on malformed keys (swallows the contracts evaluator's throw into deny). `permissionKeyFor` derives keys from `PERMISSION_CATALOG` only and returns `null` for event-only/unknown actions — no keys invented.
- No grantable journal-only keys exist (`create_journal`/`post_journal`/`reverse_journal` on `accounting` are event-only in the registry): journal create/post gated on `create:accounting`, reverse on `update:accounting`. Banking/journals/reports have no separate permission keys: gated on `read:accounting` (server list-accounts/trial-balance/P&L/balance-sheet/general-ledger routes all check it).
- Dirty guard baselines are per-form, not "any state non-empty": dates defaulting to today, `allowPosting: true`, the two empty journal lines, and pre-filled initials (vendor-bill from receipt, vendor/customer payments, purchase-return seeded drafts, sales-order preview-defaulted `orderDate`) do NOT count as dirty. Derived fields (`outstandingMinor`/`currency` on record-payment) are excluded. Half-filled draft rows (purchase-order, vendor-payment) DO count as dirty.
- `common:unsavedChanges.{title,message}` and `common:actions.discard` exist in contracts locales (en + ar, added by the locales agent) and match the English fallbacks used in the guard; `common:actions.cancel` already existed. The keys-resolve regression net passes on all new `t()` calls.
- Sign-out residual gap: auth is still scaffold (`useSession()` always returns null, sign-in doesn't write the token yet) — `signOut()` clears what exists, but there is no real session to revoke yet; see the comment in `lib/auth/session.ts`.
- Org-switch guard warns + confirms, it does not outright block; drain safety across an org change is unverified (warning only, per QA §7). Sign-out/org-switch warning strings are hardcoded English (QA P3 12; locales owned by another agent).
- Route-level gating does not block direct deep-link navigation — server 403 remains the enforcement.
- Verification notes: `npx tsc` gave non-reproducible error sets across identical runs (phantom errors referencing older code versions — a parallel agent was editing files in this working copy mid-verification, e.g. `keys-resolve.test.ts` changed at 14:18); the direct binary `./node_modules/.bin/tsc --noEmit` was stable (exit 0, twice identical). The first full vitest run failed only on `keys-resolve` (4 journalDetail keys) because of a stale Vite transform cache in `node_modules/.vite` predating the locales agent's additions; after `rm -rf node_modules/.vite`, the full suite passes (52 files / 379 tests).

## Modified files (this workstream)

- `apps/mobile/src/features/permissions-module/permissions-api.ts` — NEW
- `apps/mobile/src/features/permissions-module/lib/permissions.ts` — NEW
- `apps/mobile/src/features/permissions-module/index.ts` — NEW
- `apps/mobile/src/features/permissions-module/__tests__/permissions.test.ts` — NEW (11 tests)
- `apps/mobile/src/features/more-module/lib/launcher.ts` — NEW
- `apps/mobile/src/features/more-module/__tests__/launcher.test.ts` — NEW (5 tests)
- `apps/mobile/src/lib/navigation/use-dirty-back-guard.ts` — NEW
- `apps/mobile/src/app/(tabs)/lib/create-actions.ts` + `__tests__/create-actions.test.ts`
- `apps/mobile/src/app/(tabs)/_layout.tsx` — Create sheet fail-closed + retry
- `apps/mobile/src/app/(tabs)/more.tsx` — orphan destinations + sign-out wiring
- `apps/mobile/src/features/dashboard-module/lib/home.ts` + `__tests__/home.test.ts` (fixture typed to `PermissionStatement['resource'][]`)
- `apps/mobile/src/features/dashboard-module/index.tsx` — org-switch guard
- `apps/mobile/src/features/dashboard-module/activity-feed-list.tsx` + `lib/activity-feed.ts`
- `apps/mobile/src/design-system/activity-feed-item.tsx` — `showChevron` prop
- `apps/mobile/src/features/more-module/types.ts`, `more-screen.tsx`, `more-view.tsx`, `index.ts`, `lib/grouping.ts`
- `apps/mobile/src/features/sidebar-module/sidebar-api.ts` (`sidebarImpliesCreate` removed) + `__tests__/sidebar-api.test.ts`
- `apps/mobile/src/lib/sync/signout.ts` — `getOrgSwitchWarning()`
- `apps/mobile/src/lib/auth/session.ts` — `SESSION_TOKEN_KEY`, `signOut()`
- 11 gated list routes + purchase-order/vendor-bill/vendor-payment/accounts/journal list views + containers
- `apps/mobile/src/features/accounting-module/details/journal-detail-container.tsx` — post/reverse gating
- `apps/mobile/src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx` — confirm/cancel gating
- `apps/mobile/src/features/inventory-transfer-module/details/inventory-transfer-details.tsx` — lifecycle gating
- Dirty guard applied to 12 forms + copy plumbing: `features/item-module/forms/` (form, types, copy hook), `features/inventory-adjustment-module/forms/` (form, types, copy hook), `features/inventory-transfer-module/forms/` (form, types, copy hook), `features/party-module/forms/create-party-form.tsx`, `features/sales-order-module/forms/create-sales-order-form.tsx`, `features/vendor-bill-module/forms/create-vendor-bill-form.tsx`, `features/purchase-order-module/forms/create-purchase-order-form.tsx`, `features/customer-payment-module/forms/record-payment-form.tsx`, `features/vendor-payment-module/forms/record-vendor-payment-form.tsx`, `features/purchase-return-module/forms/create-purchase-return-form.tsx`, `features/accounting-module/forms/` (account-create-form + container, journal-create-form + container)
- `apps/mobile/TODO.md` — this section

## Verification

- Mobile typecheck (`apps/mobile`: `./node_modules/.bin/tsc --noEmit`): **exit 0, clean, twice identical** (2026-12-01 14:22). Note: `npx tsc` was flaky in this session (see Decisions); use the direct binary.
- Full mobile suite (`EXPO_PUBLIC_API_URL=http://localhost:3000/api npx vitest run`, after clearing stale `node_modules/.vite`): **52 files, 379/379 pass** (2026-12-01 14:21). New tests in this workstream: permissions 11, launcher 5 (plus create-actions + home suites 24/24).
- Not run: `expo export`, lint, any on-device check (Android back-button behavior verified only by code inspection — `beforeRemove` covers hardware + header back per Expo Router docs; not tapped on a device).

## Pending / follow-ups (not this workstream)

- [ ] Journal-only permission keys (`create_journal`/`post_journal`/`reverse_journal`) are event-only in the registry — needs a contracts/server decision if finer gating is wanted; currently gated on `create:accounting`/`update:accounting`.
- [ ] Sign-out/org-switch warning strings are hardcoded English — locales agent to add keys (QA P3 12).
- [ ] Sign-out residual auth gap: no real session/token yet; when sign-in writes the token, verify `signOut()` revokes/ends it.
- [ ] Org-switch drain safety across an org change is unverified (warning only).
- [ ] Dirty guard: no automated test (hook needs a navigation context; would need a navigator harness). Manual on-device check owed: edit a form, press Android back, expect the discard dialog.

# Mobile Redesign — Phase 5 QA: coordinator completion (2026-12-01)

## Task Overview
Coordinator close-out: verify the three fix streams, fix the leftover
hardcoded sign-out/org-switch strings, push in reviewable commits,
verify CI on #439, write the QA report. No device/simulator and no live
server in this session — device/live checks are listed as prerequisites
in `qa-phase5/QA-REPORT.md` §5, not claimed.

## Completed

- [x] Verified fix streams locally (2026-12-01 ~14:30): mobile tsc clean; mobile vitest 385/385 (53 files, bare run, no env var); contracts vitest 644/644; contracts build regenerates barrel clean; iOS + Android `expo export` exit 0.
- [x] Leftover fix: sign-out/org-switch warnings moved to `sync:guards.*` locales (en + ar) with pure tested builders (`lib/sync/signout-text.ts`, 6 tests); reconstructed 26 missing `sync:status.*` / `sync:conflict.*` keys the `keys-resolve` test caught after a locale clobber (see QA-REPORT.md §8 — Arabic values need native-speaker review).
- [x] Pushed 5 grouped commits to `feat/mobile-redesign` (i18n `0130a6d`, forms `44a2ca4`, navigation `f131616`, docs `08870ca`) — 199 files.
- [x] CI incident on `08870ca`: Typecheck & build + Web e2e failed on server typecheck — Phase 5 added `INVENTORY_*_FORBIDDEN` to contracts unions without server map entries. Fixed in `709d3ad` (2 server error maps + 4 API locale files); server typecheck verified locally first (exit 0). Re-dispatched: all 5 checks green on `709d3ad`; Deploy-job failure is the known manual-dispatch artifact (deploy.yml runs deploy on non-PR events; fails closed at the pre-deploy migrate step, nothing deployed).
- [x] QA report written: `qa-phase5/QA-REPORT.md` (§14 DoD walkthrough + §5 device/live checklist + §6 follow-ups).

## Pending / follow-ups (not this phase)

- [ ] Device + live-server checklist (`qa-phase5/QA-REPORT.md` §5) — needs a human with a device; blocked until auth is implemented (sign-in dead-ends on a fresh install).
- [ ] Server-side pagination for the 4 fetch-all lists; list virtualization; sync-engine drain triggers (PowerSync readiness track); auth implementation; journal-only permission keys; Idempotency-Key acceptance on the customer-payment create route; vendor dedup.
- [ ] Rebase chain: #439 unmergeable until #408 lands (dev took migration 0066); gated on the user's merge decision for #408. Do NOT rebase or merge.
