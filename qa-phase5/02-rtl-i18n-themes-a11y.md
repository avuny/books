# Phase 5 QA — RTL + i18n + Themes + Accessibility

**Stream:** 02-rtl-i18n-themes-a11y · **Date:** 2026-12-01 · **Auditor:** RTL + i18n + themes auditor (read-only)
**Scope:** `apps/mobile/src` (374 files), `apps/mobile/global.css`, `src/theme/tokens.ts`, `src/i18n/*`,
`packages/contracts/src/*/locales/{en,ar}.json` (43 modules). Working copy `~/workspace/mobile-redesign/`.
**Method:** static greps + Python analysis of flattened locale JSONs and all static `t()` calls;
key rendering behaviour verified by executing the installed `i18next` against the real contracts JSON
(see §3.5). No code was changed. No live device/RTL visual check was done — this is a static audit.

## Verdict

**Not shippable as-is for Arabic.** English (LTR) is in good shape. Three user-visible Arabic defects
block RTL shipment, plus one systemic gap:

1. **Pagination summaries render literal placeholders** — Items, Stock Movements, Inventory
   Adjustments and Warehouse lists show `{from}–{to} of {total}` verbatim (proven, §3.2).
2. **Raw i18next key fragments render on screen** — Home activity/attention titles
   (`ui.widgets.recent_activity`, `ui.widgets.attention`), the no-org EmptyState title
   (`ui.series.inventory`), the sign-in / sign-up / forgot-password screens (`signIn.title` etc.)
   and the 404 screen (`notFound`) — 7 sites with no English default at all (§3.3).
3. **Switching to Arabic does not switch the layout** — `I18nManager.forceRTL` only takes effect
   after an app reload, and there is no reload, no restart prompt and no user notice; strings turn
   Arabic while the layout stays LTR until the user manually restarts (§1.2). The locale choice is
   also **not persisted** — it resets to English on every cold start (§1.2).

Themes are shippable: the token system is complete and only 2 pre-redesign sync files use hard-coded
palette classes (they handle dark mode manually, so they look right but violate the rule). The
design-system accessibility pattern is good; only 5 raw `Pressable`s lack an explicit label and all
5 wrap visible text.

## Severity counts

| Severity | Issues | Sites / occurrences |
|---|---|---|
| **High** | 4 | 11 user-visible sites + 2 systemic (RTL reload, locale persistence) |
| **Medium** | 5 | 165 invented `t()` keys with English defaults + 33 hard-coded palette classes (2 files) + 2 `ml-4` + ~20 `formatMinorAmount` call sites + interpolation-convention clash |
| **Low** | 7 | 5 Pressables without `accessibilityLabel`; small tap targets (sm Button 36pt, line-remove buttons); `formatDashboardChange` hard-coded `.`; `bg-foreground` decorative dots; `YYYY-MM-DD`/`0` placeholders (acceptable); `currencyDigits` hard-coded `'en'` (justified) |
| **Info / not a mobile defect** | 3 | `platform-admin` has no `ar.json` at all (593 keys, contracts-level, namespace not used by mobile); `crm`/`lead` duplicate namespace (harmless); 57 dynamic template-literal `t()` keys not statically verifiable |

Headline numbers: **172 of 961 static `t()` calls (17.9%) resolve to no contracts key** — 165 render an
English default, 7 render a raw key fragment. Contracts en↔ar parity is **clean for all 42
mobile-used modules (0 missing keys in either direction)**; the i18n gap is entirely mobile-side
invented keys, not missing Arabic translations.

---

## 1. RTL audit

### 1.1 Hard-coded directional positioning — clean, 1 exception

| File:line | Finding | Severity | Fix |
|---|---|---|---|
| `src/features/sync/conflict-view.tsx:131–132` | `ml-4` on nested "keep mine / keep server" field rows — indents the wrong side in RTL | Medium | `ml-4` → `ms-4` (same file already uses `rtl:rotate-180` correctly) |
| — | `left:` / `right:` / `marginLeft` / `marginRight` / `paddingLeft` / `paddingRight` / `text-left` / `text-right` / `left-*` / `right-*` / `flex-row-reverse` / `textAlign` — **0 hits** in `src/` | — | — |
| — | `I18nManager.isRTL` hand-flipped layouts — **0 hits** outside `src/i18n/` | — | — |
| `src/features/dashboard-module/components/monthly-bar-chart.tsx:37` | `gap-x-4` in legend row — **not a violation**: horizontal gap is direction-agnostic, order flips with `flex-row` | — | — |
| `src/design-system/bottom-sheet.tsx:28` | `absolute inset-0` backdrop — symmetric, **not a violation** | — | — |

Positive evidence: `ms-/me-/ps-/pe-/start/end` utilities used 102×, `text-end` 17×, `flex-row` 89×
(RN flips `flex-row` under RTL automatically), `text-center` 14× (symmetric).

### 1.2 RTL switching behaviour — High

Path: **More → language selector** (`src/features/more-module/more-screen.tsx:251`,
`handleSelectLocale`) → `setLocale` (`src/i18n/index.ts`) → `i18n.changeLanguage` →
`languageChanged` listener → `applyRtl` → `I18nManager.allowRTL` + `forceRTL`. Correct wiring,
with one documented caveat that is now a ship-blocker:

| File:line | Finding | Severity | Fix |
|---|---|---|---|
| `src/i18n/index.ts:15–20,30–32` | `forceRTL` only takes full effect after the app reloads; **no reload is ever triggered** (grep for reload/restart/`Updates`/RNRestart: no hits) and the user is not told. Switching to Arabic re-renders strings in Arabic while the layout stays LTR until a manual restart. The file's own comment says "a reload is the only step missing" — it is still missing. | High | On locale change, trigger a reload (e.g. `expo-updates` reload or equivalent) or show an explicit "restart to apply layout direction" notice; verify layout flips on a real device. |
| `src/i18n/index.ts:23–28` | **Locale is not persisted** — held in memory by i18next only, no AsyncStorage/SQLite row. Every cold start resets to English (`defaultLocale`). An Arabic user must re-select Arabic every launch, and a restart to apply RTL (above) would itself reset the language. | High | Persist the choice (the file names a tiny file/SQLite row as the follow-up; `setLocale` is the single place to add it) and restore it before first render. |
| `src/i18n/index.ts:1,30–32` | `I18nManager` use itself is correct and is the only place it appears; `src/i18n/locale.ts` keeps the decision pure/tested (`locale.test.ts` covers `isRtlLocale`/`directionForLocale`). | — | — |
| `src/i18n/use-locale.ts:13,19` | Exposes `isRTL`/`direction` but **no component outside `src/i18n/` reads `isRTL`** — no hand-flipped layouts to maintain. | — | — |

### 1.3 Directional icons / chevrons — clean

| File:line | Finding | Severity |
|---|---|---|
| `src/design-system/app-header.tsx:29` | Back glyph `‹` with `rtl:rotate-180` ✓ | — |
| `src/design-system/list-row.tsx:55` | Chevron `›` with `rtl:rotate-180` ✓ | — |
| `src/design-system/selector.tsx:64` | Chevron `›` with `rtl:rotate-180` ✓ | — |
| — | No other directional glyphs (`› ‹ → ← » «`) outside comments; no `ChevronRight/ArrowRight` icon components at all | — |
| `src/features/dashboard-module/components/monthly-bar-chart.tsx:8–11` | Bars are `flex-row` so order flips chronologically right-to-left in Arabic; month labels come from `Intl` in the container's locale ✓ (claim verified in code) | — |

### 1.4 Numbers / phone / code — no violations found

No `text-left`/`text-right` on numeric fields, no LTR-forced containers for phone numbers or codes
were found. Money is forced to Latin digits by design (`-u-nu-latn` in the formatters, §3.2) — a
deliberate product choice, not an RTL bug, but worth confirming with the owner: Arabic-locale users
see `125.00 USD` with Western digits rather than Eastern Arabic digits.

---

## 2. Themes audit

### 2.1 Token definitions — complete, 1:1 match

`global.css` defines **19 tokens**, each in both `@variant light` and `@variant dark`:
`background, foreground, card, card-foreground, border, muted, muted-foreground, primary,
primary-foreground, secondary, secondary-foreground, destructive, destructive-foreground,
success, warning, info, chart-1, chart-2, overlay`. `src/theme/tokens.ts` lists the same 19
names — no mismatch.

| Check | Result |
|---|---|
| Token used but undefined | **None.** Every `bg-/text-/border-/ring-` root used in `src/` resolves to a defined token, once size/alignment false positives (`text-sm`, `text-end`, `border-b`) are excluded. |
| Token defined but unused | **None.** All 19 tokens are used (least-used: `secondary` 2×, `info` 3×, `overlay` 2×, `success` 4×). |
| `dark:` variants | 35 usages, **all inside the 2 sync files below** — the rest of the app relies on Uniwind theme switching, which is the correct pattern. `light:` 0× (correct — no light-only overrides). |
| Theme switching | `src/theme/use-theme.ts` — `Uniwind.setTheme('light'|'dark'|'system')`, default `'system'`; More screen wires it (`more-screen.tsx:246–248`). No app-level persistence of the theme preference was found (Uniwind-internal persistence not verified). |

### 2.2 Hard-coded colours — confined to 2 files (Medium)

| File:line | Finding | Severity | Fix |
|---|---|---|---|
| `src/features/sync/conflict-view.tsx:80–168` | 17 hard-coded palette classes: `bg-white`, `border-neutral-200`, `text-neutral-900/600/500`, `text-green-700`, `text-blue-600`, `text-red-600`, each with a manual `dark:` twin (`dark:bg-neutral-900`, `dark:text-neutral-100/400`, `dark:text-green-400`, `dark:text-blue-400`, `dark:text-red-400`). Pre-redesign sync code; looks correct in both themes but bypasses the token system and will drift. | Medium | Map to tokens: card → `bg-card border-border`, headings → `text-foreground`, body → `text-muted-foreground`, keep-mine/server links → `text-info`, error → `text-destructive`, success → `text-success`. Delete the `dark:` twins. |
| `src/lib/sync/sync-status-view.tsx:82–199` | 16 hard-coded palette classes, same pattern (`bg-white`, `neutral-*`, `green-700`, `amber-600`, `blue-600`, `red-600` + `dark:` twins). Same fix. | Medium | Same mapping; `amber` (pending) → `text-warning`. |
| — | Hex codes / `rgb(` / `rgba(` in `src/`: **0** (only occurrences are the token *definitions* in `global.css`, which is where they belong). `bg-white`/`text-black` etc. elsewhere: **0**. `StyleSheet.create` / inline `style={{...}}` with colours: **0** (only `style={{color, fontSize}}` from tab-bar props and a chart `%` height). | — | — |
| `src/features/dashboard-module/dashboard-view.tsx:263–264` | Decorative chart glyph dots use `bg-foreground` — a defined token, renders fine, but semantically odd (foreground colour as a chart swatch). | Low | Use `bg-chart-1` / `bg-muted-foreground` if the dots are meant to be chart marks. |
| `src/app/(tabs)/_layout.tsx:63–64` | Tab tints via `useCSSVariable('--color-primary')` / `'--color-muted-foreground'` — theme-aware ✓ | — | — |

Note the two violating files are also the two worst i18n offenders (§3.3) — they are pre-redesign
code that missed both the token pass and the contracts-locale pass. Fixing them once covers both.

---

## 3. i18n audit

### 3.1 (a) Locale parity

**Contracts en↔ar parity: clean for every module mobile uses.** All 42 modules wired into
`src/i18n/resources.ts` have identical flattened key sets in `en.json` and `ar.json`
(0 keys missing in either direction). Method: recursive flatten of every
`packages/contracts/src/<module>/locales/{en,ar}.json`.

| Module group | en keys | ar keys | Missing in ar | Missing in en |
|---|---|---|---|---|
| All 42 mobile-used modules (accounting, activity, batch, common, assembly-*, bill-of-materials, customer-payment, dashboard, data-exchange, inventory-*, item, item-category, lead, opportunity, organization*, party, payment-term, purchase-*, role, sales-*, stock-movement, supplier/sales-credit-note, sync, unit*, user, vendor-*, warehouse*) | — | — | **0** | **0** |
| `platform-admin` — **not used by mobile** (no namespace in `resources.ts`) | 593 | 0 — **`ar.json` does not exist** | **593** | 0 |

The `platform-admin` gap is contracts-level, not a mobile defect, but it means any future mobile
surface using that namespace has zero Arabic. Flag to the contracts owner; do not fix from mobile.

**Mobile `t()` keys vs contracts keys — the real gap.** Of 961 static `t('…')` calls in `src/`
(excluding tests), **172 (17.9%) have no matching contracts key**: 165 render an English default
value, 7 render a raw key fragment. 57 further calls use template-literal keys
(`t(\`labels.status.${s}\`)`) and are not statically verifiable; spot checks pass
(`item:type.active`, `accounting:labels.journalStatuses.DRAFT`, `inventory-transfer:labels.status.*`
all exist; the two misses found were guessed enum values, not real call sites — see §3.5).

Missing keys by namespace (call sites; unique keys in brackets) — full list in Appendix A:

| Namespace | Sites | Unique | Worst files |
|---|---|---|---|
| `common` | 46 | 23 | `more-screen.tsx` 19 (`more.*` — no `more` namespace exists in contracts, deliberate English fallback per the file's own comment); `common:errors.generic` + `common:actions.retry` ×21 refs across 12 files; `common:labels.none`, `common:errors.validation` |
| `accounting` | 36 | 35 | `journal-detail-container.tsx` 8 (`journalDetail.*`), `reports-container.tsx` 8 (`reports.*`), `journal-create-container.tsx` 6 (`journalCreate.*`), `banking-container.tsx` 4, `journal-list-container.tsx` 4 |
| `inventory-transfer` | 29 | 29 | `inventory-transfer-details.tsx` 30 total incl. `ui.*` (back/reference/date/source/destination/created/dispatched/lines…); list 4 |
| `sync` | 22 | 20 | `conflict-view.tsx` 11 (`conflict.*`), `sync-status-view.tsx` 10 (`status.*` — contracts `sync` only has `status.{failed,pending,pendingPayment,pendingSync,synced}`) |
| `purchase-return` | 10 | 5 | `purchase-return-details.tsx` 6 (`ui.titleNoNumber/back/receipt/notes/lines`) |
| `warehouse` | 4 | 4 | `warehouse-details.tsx` 6 total incl. `details.stockTitle/stockEmpty/stockItems/stockTotal` |
| `inventory-adjustment` | 4 | 4 | list/details (`list.search`, `pagination.next`, `fields.unitCost`) |
| `purchase-order` | 3 | 3 | `pagination.pageOf/previous/next` — invented default `'Page {page} of {pages}'` (contracts uses `{pageCount}` elsewhere) |
| `purchase-receipt` | 4 | 3 | details (`ui.back/purchaseOrder/lines`) |
| `organization` | 3 | 1 | `organization:noOrg` ×3 (has English default, fine as a stopgap) |
| `dashboard` | 3 | 3 | **No default — raw key rendered, see §3.3** |
| `auth` | 3 | 3 | **No namespace at all — raw key rendered, see §3.3** |
| `sales-delivery`, `sales-invoice`, `stock-movement`, `vendor-bill`, `vendor-payment` | 1 each | 1 each | single invented keys with defaults |

Two structural notes:
- `src/i18n/resources.ts` maps **both `crm` and `lead` namespaces to the same `lead` translations** —
  harmless duplication, but a future edit to one will silently not apply to the other; pick one.
- The file's own comment is explicit that mobile "adds no new locale keys without a contracts
  change" — yet 172 call sites do exactly that via inline English defaults. The defaults were a
  reasonable stopgap during the redesign; they are now the largest single i18n debt item. The fix
  is contracts-side: add the keys (per AGENTS.md rule 12 / `docs/COPY.md`: zero hard-coded strings)
  to `packages/contracts/src/<module>/locales/{en,ar}.json`, then drop the defaults.

### 3.2 (b) Formatting — mostly locale-aware, 2 real defects

| File:line | Finding | Severity | Fix |
|---|---|---|---|
| `src/features/item-module/list/item-list.tsx:79–84`, `src/features/stock-movement-module/list/stock-movement-list.tsx:91–96`, `src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:82–87`, `src/features/warehouse-module/list/warehouse-list.tsx:72–77` | **Pagination summaries render literal placeholders.** These call `t('…:pagination.summary', { from, to, total, defaultValue: '…' })` passing values as i18next interpolation options — but the contracts values use **single braces** (`'{from}–{to} of {total}'`, `'Showing {from} to {to} of {total} adjustments'`), while i18next interpolates only `{{…}}`. Proven with the installed i18next + real contracts JSON: `t('item:pagination.summary', {from:1,to:10,total:42})` → `"{from}–{to} of {total}"`. The `defaultValue` is ignored because the key exists. | **High** | Use the manual-`.replace` pattern the codebase already uses (`sales-order-list.tsx:317–320`, `party-list.tsx:300–302`): `t('…:pagination.summary').replace('{from}', …).replace('{to}', …).replace('{total}', …)`. Same bug class as the web rule in AGENTS.md §4.13. |
| `src/features/purchase-order-module/lib/format-money.ts:19,36–47` | `formatMinorAmount` builds money as `` `${wholeFmt}${'.'}${frac} ${currency}` `` — **hard-coded `.` fraction separator and currency *code* suffix** (`12,500.00 USD`) instead of `Intl` currency formatting, and `locale` is optional. 2 call sites omit it (`record-vendor-payment-form.tsx:155,383` → device locale fallback, inconsistent with the rest). The existing test pins the wrong shape (`'125.00 USD'`). | Medium | Route purchase/vendor flows through the same `Intl`-based `formatMinorMoney` used by sales (`src/lib/money.ts`), or make `formatMinorAmount` use `Intl.NumberFormat(locale, {style:'currency'})` with `formatToParts` like its siblings; always pass `locale`. |
| `src/lib/money.ts:19`, `src/features/purchase-order-module/lib/format-money.ts:19`, `src/features/accounting-module/lib/money.ts:41` | `new Intl.NumberFormat('en', …)` / `'en-u-nu-latn'` — hard-coded `'en'`, but **only to read `maximumFractionDigits`** (locale-independent currency metadata). Justified, not a user-visible defect. | Low | Optional: leave, or add a comment saying the locale is irrelevant here. |
| `src/features/dashboard-module/dashboard-api.ts:368` | `formatDashboardChange` builds percent strings by hand (`+12.50%`) with a hard-coded `.` — Arabic users get a Western decimal separator in change badges. | Low | Format via `Intl.NumberFormat(locale, {style:'percent'})` or keep the exact-BigInt math and localise only the separator. |
| `src/lib/sync/sync-status-view.tsx:91,105` | `t('status.lastSynced', 'last synced {{time}}', { time: lastSyncedAt })` — the `{{time}}` interpolation works, but the value is a **raw ISO string** (`2026-12-01T10:00:00Z`), not a formatted date; and `lastSyncedAt` is currently **not wired** (`more-screen.tsx:18` — lives in `sync_state`, not passed). Dead path today, wrong shape when wired. | Low | Pass a `formatDateTime(lastSyncedAt, locale)` value when wiring it. |
| — | `toLocaleString`: **0 hits**. `toFixed(`: **0 hits** in `src/`. Money/date/number display otherwise goes through `Intl.NumberFormat` / `Intl.DateTimeFormat` via `src/lib/money.ts` (`formatMinorMoney`, `formatDate`, `formatDateTime` — all take the active locale, force `-u-nu-latn` digits), `dashboard-api.ts:342` (`formatDashboardMoney`, same pattern), `accounting-module/lib/money.ts` (`formatAccountingMoney`), and local `Intl.DateTimeFormat(i18n.language, {dateStyle:'medium'})` in 4 details screens. `toString()` hits are all `URLSearchParams`/BigInt internals, not user-visible values. | — | — |

Convention clash (underlies the High above): contracts values use **single-brace** `{var}`
(209 values across mobile-used modules) except 8 `organization:billing.*` values that use
**double-brace** `{{date}}`/`{{name}}`/`{{reason}}`; mobile mixes manual `.replace('{…}')`
(12 sites, correct) with i18next-options passing (5 sites, broken for the 4 listed above).
Pick one convention and enforce it — the repo rule (AGENTS.md §4.13) is single-brace + manual
replace, which means the 8 `organization:billing` double-brace values and the sync-view
`{{time}}`/`{{count}}` defaults are the odd ones out.

### 3.3 (c) Hardcoded user-facing strings — none in JSX, 7 raw-key renders

| Check | Result |
|---|---|
| Literal strings inside JSX `<Text>` | **0 hits.** |
| `Alert.alert` / `Alert.prompt` | **0 hits.** |
| Hard-coded `title=` / `label=` / `accessibilityLabel=` props | **0 hits.** |
| `placeholder="…"` literals | 14 hits, all format hints, **acceptable**: `placeholder="YYYY-MM-DD"` ×13 (the field requires ISO input) and `placeholder="0"` ×1. Not prose. |
| Raw i18next keys rendered (no default) — **High** | 7 sites, proven by execution (see §3.5): |

| File:line | Key | What the user sees |
|---|---|---|
| `src/app/(auth)/sign-in.tsx:13` | `auth:signIn.title` | `signIn.title` — there is **no `auth` namespace** in `resources.ts` and no `auth` module in contracts |
| `src/app/(auth)/sign-up.tsx:9` | `auth:signUp.title` | `signUp.title` |
| `src/app/(auth)/forgot-password.tsx:9` | `auth:forgotPassword.title` | `forgotPassword.title` |
| `src/features/dashboard-module/index.tsx:387` | `dashboard:ui.widgets.recent_activity` | `ui.widgets.recent_activity` — Home activity section title; contracts `dashboard.ui` has **no `widgets` key at all** |
| `src/features/dashboard-module/index.tsx:389` | `dashboard:ui.widgets.attention` | `ui.widgets.attention` — Home attention section title |
| `src/app/(tabs)/items.tsx:22` | `dashboard:ui.series.inventory` | `ui.series.inventory` — EmptyState title when no org is selected (first-run screen); `ui.series` has income/expenses/sales/purchases only |
| `src/app/+not-found.tsx:8` | `common:notFound` | `notFound` |

The auth screens are scaffolds ("Real form lives in `src/features/auth-module/forms/`"), but they
are reachable routes, so the raw keys are user-visible today.

### 3.4 i18n plumbing — correct, with the two gaps in §1.2

- `src/i18n/resources.ts` mirrors web's namespace list + the `sync` namespace; 43 namespaces,
  all from `@avuny/contracts` (workspace symlink verified). No invented namespaces except the
  `more.*`/`auth` usages, which are *calls*, not resources.
- `src/i18n/index.ts`: `defaultNS: 'common'`, `fallbackLng: 'en'`, `returnNull: false`,
  `escapeValue: false`; `setLocale` ignores unknown values; `getLocale` falls back to `'en'`.
- Language switcher path confirmed: More → `handleSelectLocale` → `setLocale` (§1.2).
- Tests: `src/i18n/__tests__/locale.test.ts` covers locale coercion/direction only — there is **no
  test asserting that every `t()` key resolves** (a parity test like the contracts
  `locales.test.ts` pattern would have caught all 172).

### 3.5 Verification notes (so the Highs can be re-checked)

Run from `apps/mobile` with the installed `i18next` and the real contracts JSON:

```js
i18n.init({ lng: 'en', ns: ['item'], defaultNS: 'item',
  resources: { en: { item: require('../../packages/contracts/src/item/locales/en.json') } },
  interpolation: { escapeValue: false }, returnNull: false });
i18n.t('item:pagination.summary', { from: 1, to: 10, total: 42, defaultValue: '10 of 42' })
// → "{from}–{to} of {total}"        (literal braces — High §3.2)
i18n.t('auth:signIn.title')           // → "signIn.title"  (raw key — High §3.3)
i18n.t('common:notFound')             // → "notFound"
i18n.t('sync:status.lastSynced', 'last synced {{time}}', { time: '2026-12-01T10:00:00Z' })
// → "last synced 2026-12-01T10:00:00Z"  (works, but raw ISO — Low §3.2)
```

---

## 4. Accessibility spot-check

Raw `Pressable`/`TouchableOpacity` count: **19** (`Pressable` 19, `TouchableOpacity` 0).
(The design-system components — Button, ListRow, Selector, FilterChips, BottomSheet, AppHeader,
SectionHeader — wrap `Pressable` internally and all set `accessibilityRole` + `accessibilityLabel` +
usually `accessibilityState`; they are counted separately below, not in the 19.)

| Metric | Count |
|---|---|
| Missing `accessibilityLabel` | **5 of 19** (all 5 have `accessibilityRole`; 0 missing both) |
| Missing `accessibilityRole` | **0 of 19** |
| No 44pt min-height class in the tag | 7 of 19 (2 are non-targets: backdrop overlay, tab-bar button sized by the tab bar) |

### 4.1 Missing `accessibilityLabel` — Low (all wrap visible text, so a screen reader announces content)

| File:line | Element | Why Low | Fix |
|---|---|---|---|
| `src/design-system/selector.tsx:73` | Option row in the select sheet | Wraps the option label `Text` | Add `accessibilityLabel={option.label}` for consistency with the trigger Pressable above it (line 49), which has one |
| `src/features/dashboard-module/dashboard-view.tsx:277` | Org row in the org switcher sheet | Wraps the org name `Text` | Add `accessibilityLabel={org.name}` |
| `src/features/inventory-adjustment-module/forms/create-inventory-adjustment-form.tsx:302` | "+ Add line" dashed button | Wraps `+ {copy.addLineLabel}` text | Add `accessibilityLabel={copy.addLineLabel}` |
| `src/features/inventory-transfer-module/forms/create-inventory-transfer-form.tsx:272` | "+ Add line" dashed button | Same | Same |
| `src/features/item-module/forms/create-item-form.tsx:59` | Checkbox row | Wraps the field label text; has `accessibilityRole="checkbox"` + `accessibilityState` | Add the visible label as `accessibilityLabel` |

### 4.2 Tap-target size — Low

| File:line | Finding | Fix |
|---|---|---|
| `src/design-system/button.tsx:24` | `sm` size is `min-h-9` (36pt) — below the 44pt target. Used for pagination Previous/Next (`purchase-order-list-view.tsx`, `journal-list-*`, etc.). `md` is `min-h-11` ✓, `lg` `min-h-12` ✓. | Raise `sm` to `min-h-11` or keep 36pt only where the button is not the primary target; at minimum fix the pagination buttons. |
| `src/features/inventory-adjustment-module/forms/adjustment-line-fields.tsx:78`, `src/features/inventory-transfer-module/forms/transfer-line-fields.tsx:59` | Line "remove" buttons: `px-3 py-1.5` (~30pt tall) | Add `min-h-11` / larger hit slop (`hitSlop`). |
| `src/app/(tabs)/_layout.tsx:146` | Central Create tab button has no height class — **not a violation**: sized by the tab bar via `style={props.style}`; has `accessibilityLabel` + role ✓ | — |
| `src/design-system/bottom-sheet.tsx:24` | Backdrop Pressable has no height class — **not a violation**: `absolute inset-0`, full-screen target; has label + role ✓ | — |
| `src/features/dashboard-module/components/monthly-bar-chart.tsx:72` | Month column Pressable: `h-full` chart-height target, has label ✓ | — |
| `src/features/dashboard-module/activity-feed-list.tsx:45` | Activity row Pressable: wraps a full row, has `accessibilityLabel` ✓ | — |

Design-system coverage (for the record): `button.tsx`, `list-row.tsx`, `filter-chips.tsx`,
`selector.tsx` (trigger), `bottom-sheet.tsx`, `app-header.tsx`, `section-header.tsx` all set
`accessibilityRole` + `accessibilityLabel`; Button/FilterChips/Selector also set
`accessibilityState`. `min-h-11` is the standard in the design system (10 usages across 8 files).

---

## 5. Fix list (ordered by severity)

### High — fix before shipping Arabic
1. **Pagination summaries (§3.2):** replace i18next-options interpolation with manual `.replace('{from}'/…)` in `item-list.tsx:79`, `stock-movement-list.tsx:91`, `inventory-adjustment-list.tsx:82`, `warehouse-list.tsx:72`. Add a test asserting no `{…}` survives in the rendered summary.
2. **Raw keys (§3.3):** add contracts keys for `dashboard:ui.widgets.recent_activity`, `dashboard:ui.widgets.attention`, `dashboard:ui.series.inventory`, `common:notFound`, and an `auth` namespace (or point the scaffold screens at existing keys); remove the no-default calls. Highest visibility: the two Home titles.
3. **RTL reload (§1.2):** trigger a reload (or show a restart notice) when the locale changes direction; verify on a real device that Arabic flips the layout.
4. **Persist locale (§1.2):** store the choice (file/SQLite row, per the `setLocale` comment) and restore before first render — otherwise fix 3 itself resets the language.

### Medium — fix in the same pass
5. **Invented keys (§3.1, Appendix A):** add the 165 keys to contracts locales (en + ar) per module — biggest batches: `common` (23 unique, incl. `errors.generic`, `actions.retry`, `labels.none`, and the whole `more.*` set — either add a real `more` namespace or move those strings), `accounting` (35 unique: `journalDetail.*`, `journalCreate.*`, `reports.*`, `banking.*`), `inventory-transfer` (29 unique `ui.*`), `sync` (20 unique `conflict.*`/`status.*`), `purchase-return` (5 unique). Then remove the inline English defaults.
6. **Hard-coded palette (§2.2):** convert `conflict-view.tsx` and `sync-status-view.tsx` to semantic tokens (`bg-card`, `text-foreground`, `text-muted-foreground`, `text-info/destructive/success/warning`) and delete the `dark:` twins. Do together with fix 5 — same two files.
7. **`ml-4` → `ms-4`** in `conflict-view.tsx:131–132`.
8. **`formatMinorAmount` (§3.2):** format via `Intl` currency style like `formatMinorMoney`; always pass `locale` (fix the 2 call sites that omit it); update the pinned test expectation `'125.00 USD'`.
9. **Interpolation convention:** enforce single-brace + manual `.replace` everywhere; convert the 8 double-brace `organization:billing.*` values and the sync-view `{{time}}`/`{{count}}` defaults, or document the exception.

### Low — backlog
10. Add `accessibilityLabel` to the 5 Pressables in §4.1.
11. Raise Button `sm` to `min-h-11` (or scope the exception) and enlarge the two line-remove buttons.
12. `formatDashboardChange`: localise the percent decimal separator.
13. `sync-status-view`: format `lastSyncedAt` with `formatDateTime` when wiring it.
14. `dashboard-view.tsx:263–264`: `bg-foreground` dots → `bg-chart-1`/`bg-muted-foreground`.
15. Collapse the duplicate `crm`/`lead` namespaces in `resources.ts` to one.
16. Add a mobile test asserting every static `t()` key resolves (catches regressions of §3.1/§3.3 automatically).

### Out of scope for mobile (flag, don't fix here)
- `platform-admin` has no `ar.json` (593 keys) — contracts owner.
- `currencyDigits` hard-coded `'en'` — justified, no action.
- `YYYY-MM-DD` / `0` placeholders — format hints, no action.

---

## Appendix A — Full list of `t()` keys with no contracts key (172 call sites)

165 with an English default (render English in both locales) + 7 without (render a raw key fragment).
Grouped by namespace; `file:line` is the call site. Generated from the flattened contracts JSONs
and every static `t('…')` call in `apps/mobile/src` (tests excluded; dynamic template-literal keys excluded).

WITH-DEFAULT: 165  WITHOUT-DEFAULT: 7

### accounting — 36 call sites, 35 unique keys
- `accountDetail.yes` — src/features/accounting-module/details/account-detail-container.tsx:98
- `accountDetail.no` — src/features/accounting-module/details/account-detail-container.tsx:99
- `accountDetail.children` — src/features/accounting-module/details/account-detail-container.tsx:102
- `journalDetail.source` — src/features/accounting-module/details/journal-detail-container.tsx:87
- `journalDetail.lines` — src/features/accounting-module/details/journal-detail-container.tsx:90
- `journalDetail.posting` — src/features/accounting-module/details/journal-detail-container.tsx:93
- `journalDetail.reversing` — src/features/accounting-module/details/journal-detail-container.tsx:94
- `journalDetail.reversalOf` — src/features/accounting-module/details/journal-detail-container.tsx:95
- `journalDetail.reversedBy` — src/features/accounting-module/details/journal-detail-container.tsx:96
- `journalDetail.postedAt` — src/features/accounting-module/details/journal-detail-container.tsx:97
- `journalList.emptyTitle` — src/features/accounting-module/details/journal-detail-container.tsx:212
- `accountCreate.parentNone` — src/features/accounting-module/forms/account-create-container.tsx:63
- `accountCreate.yes` — src/features/accounting-module/forms/account-create-container.tsx:65
- `accountCreate.no` — src/features/accounting-module/forms/account-create-container.tsx:66
- `journalCreate.title` — src/features/accounting-module/forms/journal-create-container.tsx:72
- `journalCreate.lines` — src/features/accounting-module/forms/journal-create-container.tsx:82
- `journalCreate.addLine` — src/features/accounting-module/forms/journal-create-container.tsx:83
- `journalCreate.removeLine` — src/features/accounting-module/forms/journal-create-container.tsx:84
- `journalCreate.submit` — src/features/accounting-module/forms/journal-create-container.tsx:85
- `journalCreate.submitting` — src/features/accounting-module/forms/journal-create-container.tsx:86
- `banking.title` — src/features/accounting-module/list/banking-container.tsx:66
- `banking.totalCash` — src/features/accounting-module/list/banking-container.tsx:73
- `banking.totalBank` — src/features/accounting-module/list/banking-container.tsx:74
- `banking.emptyTitle` — src/features/accounting-module/list/banking-container.tsx:75
- `journalList.title` — src/features/accounting-module/list/journal-list-container.tsx:70
- `journalList.newEntry` — src/features/accounting-module/list/journal-list-container.tsx:79
- `journalList.allStatuses` — src/features/accounting-module/list/journal-list-container.tsx:80
- `journalList.emptyTitle` — src/features/accounting-module/list/journal-list-container.tsx:86
- `reports.title` — src/features/accounting-module/reports/reports-container.tsx:93
- `reports.asOf` — src/features/accounting-module/reports/reports-container.tsx:101
- `reports.from` — src/features/accounting-module/reports/reports-container.tsx:102
- `reports.to` — src/features/accounting-module/reports/reports-container.tsx:103
- `reports.apply` — src/features/accounting-module/reports/reports-container.tsx:104
- `reports.groups` — src/features/accounting-module/reports/reports-container.tsx:160
- `reports.totals` — src/features/accounting-module/reports/reports-container.tsx:166
- `reports.revenue` — src/features/accounting-module/reports/reports-container.tsx:207

### common — 45 call sites, 22 unique keys
- `more.title` — src/app/(tabs)/_layout.tsx:72
- `actions.retry` — src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx:80
- `errors.generic` — src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx:81
- `labels.none` — src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx:82
- `errors.validation` — src/features/inventory-adjustment-module/forms/create-inventory-adjustment.tsx:64
- `errors.generic` — src/features/inventory-adjustment-module/forms/create-inventory-adjustment.tsx:68
- `errors.generic` — src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:79
- `actions.retry` — src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:80
- `actions.retry` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:139
- `errors.generic` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:140
- `labels.none` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:141
- `errors.validation` — src/features/inventory-transfer-module/forms/create-inventory-transfer.tsx:67
- `errors.generic` — src/features/inventory-transfer-module/forms/create-inventory-transfer.tsx:71
- `errors.generic` — src/features/inventory-transfer-module/list/inventory-transfer-list.tsx:83
- `actions.retry` — src/features/inventory-transfer-module/list/inventory-transfer-list.tsx:84
- `actions.retry` — src/features/item-module/details/item-details.tsx:74
- `errors.generic` — src/features/item-module/details/item-details.tsx:75
- `errors.validation` — src/features/item-module/forms/create-item.tsx:42
- `errors.generic` — src/features/item-module/forms/create-item.tsx:46
- `errors.generic` — src/features/item-module/list/item-list.tsx:76
- `actions.retry` — src/features/item-module/list/item-list.tsx:77
- `more.title` — src/features/more-module/more-screen.tsx:89
- `more.organization.label` — src/features/more-module/more-screen.tsx:90
- `more.organization.title` — src/features/more-module/more-screen.tsx:91
- `more.sections.business` — src/features/more-module/more-screen.tsx:97
- `more.sections.inventory` — src/features/more-module/more-screen.tsx:98
- `more.sections.finance` — src/features/more-module/more-screen.tsx:99
- `more.sections.administration` — src/features/more-module/more-screen.tsx:104
- `more.modules.empty.title` — src/features/more-module/more-screen.tsx:106
- `more.modules.error` — src/features/more-module/more-screen.tsx:111
- `more.theme.label` — src/features/more-module/more-screen.tsx:125
- `more.theme.title` — src/features/more-module/more-screen.tsx:126
- `more.theme.light` — src/features/more-module/more-screen.tsx:127
- `more.theme.dark` — src/features/more-module/more-screen.tsx:128
- `more.theme.system` — src/features/more-module/more-screen.tsx:129
- `more.language.label` — src/features/more-module/more-screen.tsx:130
- `more.language.title` — src/features/more-module/more-screen.tsx:131
- `more.language.english` — src/features/more-module/more-screen.tsx:132
- `more.language.arabic` — src/features/more-module/more-screen.tsx:133
- `errors.generic` — src/features/stock-movement-module/list/stock-movement-list.tsx:88
- `actions.retry` — src/features/stock-movement-module/list/stock-movement-list.tsx:89
- `actions.retry` — src/features/warehouse-module/details/warehouse-details.tsx:61
- `errors.generic` — src/features/warehouse-module/details/warehouse-details.tsx:62
- `errors.generic` — src/features/warehouse-module/list/warehouse-list.tsx:69
- `actions.retry` — src/features/warehouse-module/list/warehouse-list.tsx:70

### inventory-adjustment — 4 call sites, 4 unique keys
- `fields.unitCost` — src/features/inventory-adjustment-module/details/inventory-adjustment-details.tsx:69
- `list.search` — src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:76
- `pagination.next` — src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:81
- `list.all` — src/features/inventory-adjustment-module/list/inventory-adjustment-list.tsx:99

### inventory-transfer — 29 call sites, 29 unique keys
- `ui.back` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:78
- `ui.reference` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:84
- `ui.date` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:85
- `ui.source` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:86
- `ui.destination` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:87
- `ui.created` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:89
- `ui.dispatched` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:90
- `ui.lines` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:91
- `ui.noLines` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:92
- `ui.requested` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:93
- `ui.dispatchedQty` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:94
- `ui.received` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:95
- `ui.pending` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:96
- `ui.events` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:97
- `ui.noEvents` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:98
- `ui.dispatch` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:101
- `ui.dispatchTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:102
- `ui.receive` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:107
- `ui.receiveTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:108
- `ui.return` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:113
- `ui.returnTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:114
- `ui.closeShort` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:119
- `ui.closeShortTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:120
- `ui.reverse` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:125
- `ui.reverseTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:126
- `ui.cancel` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:131
- `ui.cancelTitle` — src/features/inventory-transfer-module/details/inventory-transfer-details.tsx:132
- `ui.next` — src/features/inventory-transfer-module/list/inventory-transfer-list.tsx:85
- `ui.summary` — src/features/inventory-transfer-module/list/inventory-transfer-list.tsx:86

### organization — 3 call sites, 1 unique keys
- `noOrg` — src/app/(tabs)/items.tsx:23
- `noOrg` — src/app/(tabs)/purchases.tsx:22
- `noOrg` — src/app/(tabs)/sales-orders.tsx:21

### purchase-order — 3 call sites, 3 unique keys
- `pagination.pageOf` — src/features/purchase-order-module/list/purchase-order-list.tsx:77
- `pagination.previous` — src/features/purchase-order-module/list/purchase-order-list.tsx:78
- `pagination.next` — src/features/purchase-order-module/list/purchase-order-list.tsx:79

### purchase-receipt — 4 call sites, 3 unique keys
- `ui.back` — src/features/purchase-receipt-module/details/purchase-receipt-details.tsx:56
- `ui.purchaseOrder` — src/features/purchase-receipt-module/details/purchase-receipt-details.tsx:59
- `ui.lines` — src/features/purchase-receipt-module/details/purchase-receipt-details.tsx:65
- `ui.back` — src/features/purchase-receipt-module/list/purchase-receipt-list.tsx:79

### purchase-return — 10 call sites, 5 unique keys
- `ui.titleNoNumber` — src/features/purchase-return-module/details/purchase-return-details.tsx:39
- `ui.back` — src/features/purchase-return-module/details/purchase-return-details.tsx:41
- `ui.receipt` — src/features/purchase-return-module/details/purchase-return-details.tsx:44
- `ui.notes` — src/features/purchase-return-module/details/purchase-return-details.tsx:47
- `ui.lines` — src/features/purchase-return-module/details/purchase-return-details.tsx:49
- `ui.titleNoNumber` — src/features/purchase-return-module/details/purchase-return-details.tsx:59
- `ui.back` — src/features/purchase-return-module/forms/create-purchase-return-form.tsx:197
- `ui.notes` — src/features/purchase-return-module/forms/create-purchase-return-form.tsx:228
- `ui.titleNoNumber` — src/features/purchase-return-module/list/purchase-return-list.tsx:50
- `ui.back` — src/features/purchase-return-module/list/purchase-return-list.tsx:55

### sales-delivery — 1 call sites, 1 unique keys
- `ui.lines` — src/features/sales-delivery-module/details/sales-delivery-details.tsx:180

### sales-invoice — 1 call sites, 1 unique keys
- `ui.credited` — src/features/sales-invoice-module/details/sales-invoice-details.tsx:368

### stock-movement — 1 call sites, 1 unique keys
- `table.reversal` — src/features/stock-movement-module/list/stock-movement-list.tsx:101

### sync — 22 call sites, 20 unique keys
- `status.title` — src/features/more-module/more-screen.tsx:134
- `conflict.title` — src/features/sync/conflict-view.tsx:82
- `conflict.alreadyResolved` — src/features/sync/conflict-view.tsx:97
- `conflict.changedFields` — src/features/sync/conflict-view.tsx:104
- `conflict.mine` — src/features/sync/conflict-view.tsx:112
- `conflict.server` — src/features/sync/conflict-view.tsx:115
- `conflict.keepMineField` — src/features/sync/conflict-view.tsx:126
- `conflict.keepServerField` — src/features/sync/conflict-view.tsx:136
- `conflict.resolving` — src/features/sync/conflict-view.tsx:150
- `conflict.keepMine` — src/features/sync/conflict-view.tsx:150
- `conflict.keepTheirs` — src/features/sync/conflict-view.tsx:156
- `conflict.mergeApply` — src/features/sync/conflict-view.tsx:162
- `status.title` — src/lib/sync/sync-status-view.tsx:84
- `status.lastSynced` — src/lib/sync/sync-status-view.tsx:91
- `status.lastSynced` — src/lib/sync/sync-status-view.tsx:105
- `status.promoted` — src/lib/sync/sync-status-view.tsx:112
- `status.promoting` — src/lib/sync/sync-status-view.tsx:118
- `status.recoverStale` — src/lib/sync/sync-status-view.tsx:136
- `status.lastReconciliation` — src/lib/sync/sync-status-view.tsx:154
- `status.auditChainBroken` — src/lib/sync/sync-status-view.tsx:160
- `status.retry` — src/lib/sync/sync-status-view.tsx:191
- `status.promote` — src/lib/sync/sync-status-view.tsx:202

### vendor-bill — 1 call sites, 1 unique keys
- `ui.credited` — src/features/vendor-bill-module/details/vendor-bill-details.tsx:67

### vendor-payment — 1 call sites, 1 unique keys
- `ui.reference` — src/features/vendor-payment-module/details/vendor-payment-details.tsx:55

### warehouse — 4 call sites, 4 unique keys
- `details.stockTitle` — src/features/warehouse-module/details/warehouse-details.tsx:52
- `details.stockEmpty` — src/features/warehouse-module/details/warehouse-details.tsx:57
- `details.stockItems` — src/features/warehouse-module/details/warehouse-details.tsx:58
- `details.stockTotal` — src/features/warehouse-module/details/warehouse-details.tsx:59

### WITHOUT English default (renders raw key fragment)
- `auth:forgotPassword.title` — src/app/(auth)/forgot-password.tsx:9
- `auth:signIn.title` — src/app/(auth)/sign-in.tsx:13
- `auth:signUp.title` — src/app/(auth)/sign-up.tsx:9
- `dashboard:ui.series.inventory` — src/app/(tabs)/items.tsx:22
- `common:notFound` — src/app/+not-found.tsx:8
- `dashboard:ui.widgets.recent_activity` — src/features/dashboard-module/index.tsx:387
- `dashboard:ui.widgets.attention` — src/features/dashboard-module/index.tsx:389

## Appendix B — Method & reproducibility

- RTL: `grep -rn -E "marginLeft|marginRight|paddingLeft|paddingRight|left:|right:|text-left|text-right|left-|right-|flex-row-reverse|I18nManager|isRTL" src/` (+ `ml-|mr-|pl-|pr-|space-x-|inset-|translate-x|border-l-|border-r-`), chevron/glyph grep, `rtl:` usage.
- Themes: `grep -rn -E "#[0-9a-fA-F]{3,8}|rgb\(|rgba\(|bg-white|text-white|bg-black|…|bg-(neutral|red|green|blue|amber)-|text-(neutral|red|…)-"` over `src/` + `global.css`; class-token census vs the 19 `--color-*` definitions in `global.css` and `src/theme/tokens.ts`.
- i18n parity: recursive flatten of every `packages/contracts/src/<module>/locales/{en,ar}.json`, set-diff per module; `t()` extraction (961 static calls) resolved against the flattened en keys per namespace from `src/i18n/resources.ts`, with comment lines excluded and multi-line `defaultValue` checked by hand for the 8 no-default candidates (1 reclassified).
- Formatting: grep for `toLocaleString|Intl.NumberFormat|Intl.DateTimeFormat|formatCurrency|formatDate|toFixed\(|\.toString\(\)` (115 hits, triaged); hardcoded strings: `<Text…>literal`, `placeholder="…"`, `Alert.alert`, `title=/label=` greps.
- A11y: brace-aware scanner for `<Pressable …>` tags (a naive regex truncates at `=>` and undercounts labels — corrected), plus design-system component read-through.
- Scratch analysis scripts (not deliverables): `qa-phase5/scratch/audit1.py`, `audit2.py`, `audit3.py`, `audit4.py`, `parity.json`, `t-missing-final.json`, `pressables2.json`.
