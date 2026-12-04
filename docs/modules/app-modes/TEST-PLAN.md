# TEST-PLAN — App Modes & Workspace Navigation

> Companion: SPEC.md and IMPLEMENTATION-PLAN.md  
> Status: Test design only; no implementation tests have run

## 1. Strategy

Test contracts/registry first, then role validation/seed/backfill, backend navigation, web shell, mobile shell and POS continuity. UI tests do not prove authorization. Business API tests must exercise real route/service boundaries and prove entitlement/resource checks remain authoritative.

Follow docs/TESTING.md, docs/TESTING-PLAN.md and relevant package/app AGENTS.md files.

## 2. Contracts and registry

- [ ] Unique mode IDs and destination IDs.
- [ ] Every destination references an existing ModuleKey.
- [ ] Product ownership derives from MODULES, never duplicated.
- [ ] Navigation permission exists and belongs to destination resource.
- [ ] Required feature keys exist in catalog.
- [ ] Sections/home/mobile-primary references exist within same mode.
- [ ] Mobile primary destinations <= 5, with no duplicates.
- [ ] Planned/retired/unreleased destinations excluded.
- [ ] Web/mobile readiness independently enforced.
- [ ] Empty mode excluded.
- [ ] Missing en/ar labels and locale-key mismatch fail checks.
- [ ] Global destinations are outside operational modes.
- [ ] Resolver is deterministic for identical input.

## 3. RBAC and role editor

### 3.1 Permission evaluation

- [ ] allow mode access inventory grants Inventory only.
- [ ] allow mode access pos grants POS only.
- [ ] deny mode access inventory overrides allow from another role.
- [ ] allow mode access * grants all registered modes.
- [ ] Existing allow *:*:* covers mode access.
- [ ] Existing deny *:*:* denies mode access.
- [ ] A specific mode grant does not grant another or unknown mode.
- [ ] Unknown IDs rejected by create/update and seed validation.
- [ ] Specific mode IDs accepted although mode is not a business resource.
- [ ] Invalid action/resource pairs rejected.
- [ ] grantsAll prevents Inventory-only actor from granting all modes.
- [ ] Owner has implicit access; none/portal/inactive has none.
- [ ] Multiple roles aggregate and any matching deny wins.

### 3.2 System roles

- [ ] Administrator wildcard includes all modes; organization-delete deny remains.
- [ ] Team manager retains only existing Core permissions and no implicit operational modes.
- [ ] Viewer receives read/list resources and registry-approved mode grants.
- [ ] Viewer does not receive POS by default.
- [ ] System role seed is idempotent and does not rename roles.

### 3.3 Role editor

- [ ] Inherit/Allow/Deny tri-state maps to correct statement.
- [ ] Changing one mode does not alter another.
- [ ] Mode access does not auto-grant resource permissions.
- [ ] Warnings/hints reflect effective destination permission and current entitlement.
- [ ] Wildcard, deny, scoped and non-editable statements are preserved.
- [ ] Existing escalation error occurs when actor cannot grant statement.
- [ ] en/ar labels exist.

## 4. Existing custom-role backfill

- [ ] Preflight is deterministic and read-only.
- [ ] A mode is derived only from existing destination-navigation permission.
- [ ] Existing denies are respected.
- [ ] allow *:*:* receives no redundant per-mode grants.
- [ ] Roles with no destination permission receive no operational mode grant.
- [ ] Planned/unreleased modes are not backfilled.
- [ ] Business permission statements remain unchanged.
- [ ] ROLE_MAX_STATEMENTS checked before writes.
- [ ] Second run produces no writes.
- [ ] Multi-role members retain expected effective visibility.
- [ ] Failures do not leave a partially applied set of role updates.

## 5. Backend navigation

For each destination/platform:

- [ ] Enabled entitlement + mode allow + destination permission includes destination.
- [ ] Off/locked/missing suite entitlement excludes destination.
- [ ] Missing/denied mode permission excludes mode.
- [ ] Missing/denied destination permission excludes destination.
- [ ] Unavailable suite does not hide unrelated destinations in mode.
- [ ] Missing required feature excludes only dependent destination.
- [ ] Unsupported platform excludes destination.
- [ ] Planned/retired destination excluded.
- [ ] Owner matches existing full-access semantics.
- [ ] Inactive, portal and nonmember get no managed operational modes.
- [ ] Mode permission without resource permission shows no protected destination.
- [ ] Resource permissions without mode access do not show/select mode.
- [ ] Global settings resolve separately under Core permissions.
- [ ] Tax is not dependent on Accounting.
- [ ] Personalized response has private/no-store cache controls.
- [ ] Legacy sidebar adapter remains consistent during migration.

## 6. Business API authorization regression

Critical: run against real route/service boundaries.

- [ ] No business endpoint checks access:mode.
- [ ] Entitled + missing resource permission returns 403.
- [ ] Resource permission + disabled/missing suite entitlement returns feature/module denial.
- [ ] Mode allow + missing resource permission cannot access data.
- [ ] Mode deny + valid business permission does not silently revoke API access; only navigation is hidden.
- [ ] Direct canonical record route still checks entitlement, resource permission and tenant scope.
- [ ] Forged mode/platform parameter cannot affect API authorization.
- [ ] Organization isolation and record scope are unchanged.
- [ ] Each advertised destination's API has product entitlement enforcement evidence.

## 7. Routing and web UI

- [ ] Mode switcher is separate from organization switcher.
- [ ] Active name/icon visible.
- [ ] Only current mode permitted destinations render.
- [ ] One-mode skips redundant launcher; multi-mode may show it.
- [ ] Saved mode restores only when still selectable.
- [ ] Deep link takes precedence over saved preference.
- [ ] Authorized direct link opens focus view without denied navigation.
- [ ] Unauthorized deep link never leaks record fields.
- [ ] Browser refresh/back/forward restore correct mode and route.
- [ ] Cross-mode link preserves context where appropriate.
- [ ] Settings, Overview, Search, Notifications and Sync stay global.
- [ ] Role/entitlement changes refresh without logout.
- [ ] No-mode/empty state is useful.
- [ ] Keyboard, ARIA, screen reader, light/dark, English/Arabic and RTL pass.

## 8. Mobile/tablet/offline

- [ ] Header selector opens bottom sheet.
- [ ] Phone uses no more than five real primary destinations.
- [ ] More exposes remaining destinations.
- [ ] Tablet uses navigation rail/adaptive expanded navigation.
- [ ] Mode change preserves route state where supported.
- [ ] Preference keyed by member + org + device.
- [ ] Org switch does not reuse another org's mode.
- [ ] Offline launch uses cached nav as stale presentation only.
- [ ] Switching mode does not clear SQLite, PowerSync or outbox.
- [ ] Mode change does not alter sync tenant/scope.
- [ ] Reconnection refreshes authorization/navigation.
- [ ] Replay rejection keeps pending/failed operation visible with reason.
- [ ] Sign-out with pending outbox is not silently destructive.

## 9. POS

- [ ] POS hidden where transaction workflow is not shipped.
- [ ] POS identity/layout is clear and touch-friendly.
- [ ] Active cart exit requires preserve/park/cancel.
- [ ] Preserved transaction survives navigation, app restart and reconnect.
- [ ] Pending capture/payment/promotion follows current sync/expiry rules.
- [ ] No duplicate transaction/payment lifecycle introduced.
- [ ] Mode does not bypass Sales entitlement/resource permission.
- [ ] Register/branch scope independently enforced.
- [ ] Cashier without register scope cannot transact by entering POS.

## 10. Release matrix

| Dimension | Required cases |
|---|---|
| Member | Owner, Administrator, Team manager, Viewer, custom role, multi-role, inactive, portal/nonmember |
| Permission | Allow, deny, wildcard, no statement, specific mode ID, broad wildcard, resource deny |
| Entitlement | Enabled, off, locked, missing snapshot, feature off, partial mode availability |
| Platform | Web, mobile, web-only, mobile-only, planned, retired |
| Navigation | One mode, multiple, zero, deep link, direct record, cross-mode, stale preference |
| Locale/layout | English LTR, Arabic RTL, compact phone, tablet, desktop |
| Offline | Online, cached offline, pending outbox, revoked offline, reconnect/replay |
| POS | Empty cart, active cart, preserve, cancel, pending payment, failed promotion, register denial |

## 11. Verification evidence

Use scripts that actually exist in the current package.json files. At minimum, identify and run applicable contracts typecheck/tests/build, role unit/integration tests, server unit/integration tests with test DB, OpenAPI/client generation, web typecheck/lint/unit/e2e, mobile typecheck/lint/unit/dev-build smoke, locale parity and Drizzle schema/migration generation/diff.

Record exact command, exit status and concise result in PROGRESS.md. Tests written but not run must be marked not run, not passed.


## 12. Amendment A: modes and widgets as data (Proposed)

| Area | Test |
|---|---|
| Seed | Migration seeds 8 system modes per organization; ids unchanged; existing `access:mode` statements still resolve. |
| CRUD | Create, rename, hide custom and system modes; delete custom only; deleting a system mode returns 4xx. |
| Delete | Deleting a custom mode removes or flags role statements naming it in one transaction; selected-mode preference falls back to `erp`; id lands in the retired list and cannot be recreated. |
| Hidden | A hidden system mode is not selectable; `erp` cannot be hidden; at least one selectable mode remains. |
| Authority | A mode listing a destination never exposes it without entitlement and permission. API for that destination still returns 403. |
| Catalog | Saving an unknown or unreleased destination or widget id is rejected. |
| Permission | `manage:app-mode` required for every write; member without it gets 403; edits audited. |
| Tenancy | Org A edits never appear in org B navigation. |
| Cache | A mode edit invalidates the navigation response for that org. |
| ERP | `erp` shows every destination and widget the member is permitted to see, nothing else. |
| Reset | Reset restores system modes and keeps custom modes. |
| UI | Admin page and mode switcher: en/ar, light/dark, desktop/mobile screenshots inspected. |
