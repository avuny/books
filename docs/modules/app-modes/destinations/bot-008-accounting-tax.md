# P0 destination audit — Accounting and Tax (Avuny-Bot-008)

Scope: P0 rows for **accounting** and **tax** from
[#628](https://github.com/avuny/books/issues/628) / [#618](https://github.com/avuny/books/issues/618).
Matrix columns follow IMPLEMENTATION-PLAN.md section 4. Every claim below is
verified against code on `origin/dev` (2026-12-04), never inferred from labels.
Tax stays global/contextual per SPEC.md §2.3, §6.4 and D-MODE-04: **no Tax mode**.

## Destination matrix

| Destination ID | Mode | Business resource | Product suite | Current route | Navigation permission | Entitlement | Web status | Mobile status | API enforcement | Offline behavior | Owner |
|---|---|---|---|---|---|---|---|---|---|---|---|
| accounting | accounting | `accounting` | `accounting` | Sidebar entry path `/accounting` (`packages/contracts/src/modules/registry.ts`, MODULES.accounting.sidebar). **No matching web route exists**: no `accounting` file under `apps/web/src/routes/organization/$orgId/`. | `read:accounting` (grantable; legacy sidebar keeps the entry on any grantable action of the resource). | Snapshot module key `accounting`; no feature keys. Sidebar entry has **no** `requiresModuleEnabled` flag. | **absent** — sidebar entry points at a route that does not exist. | **absent** — no screen under `apps/mobile/src/app/`. | Resource permission only: every route gates on `requirePermission(...)` (e.g. `read:accounting` in `apps/server/src/api/modules/accounting/hono-routes/list-accounts.route.ts`). **No suite-entitlement check at route or service level — gap.** | online-only (no mobile screens; no offline read/write) | `apps/server/src/api/modules/accounting/SPEC.md` |
| tax-setup | global (Settings-linked; contextual in workflows — no Tax mode) | `tax_code` | `tax` | `/organization/{orgId}/tax` exists: `apps/web/src/routes/organization/$orgId/tax/index.tsx` renders `TaxPage` with tabs codes, groups, classes, rules, profiles, policy, calculate (`apps/web/src/features/tax-module/tax-page.tsx`). | `list:tax_code` (page opens on the codes list; legacy sidebar shows on any grantable `tax_code` action). | Snapshot module key `tax`; no feature keys. Sidebar entry sets `requiresModuleEnabled: true` (registry.ts MODULES.tax_code.sidebar). | **shipped** (web page live with 7 tabs; no reports tab). | **absent** — no screen under `apps/mobile/src/app/`. | Resource permission only: routes gate on `requirePermission(P.CODE_LIST / CODE_READ / ...)` (`apps/server/src/api/modules/tax/hono-routes/tax-codes.route.ts`, same pattern in rates/groups/classes/rules/party-profiles/policy/calculate). **No suite-entitlement check at API level — gap; only the sidebar hides the entry when the module is disabled.** | online-only | `docs/modules/tax/REGISTRY.md` (issue #479) |
| tax-reports | global/contextual | `tax_report` | `tax` | No web route. Read-only APIs exist: `GET /organizations/{orgId}/tax/reports/vat-summary`, `/withholding`, `/tax-lines`, `/reconciliation` (`apps/server/src/api/modules/tax/hono-routes/tax-reports.route.ts`, marked T7). | `read:tax_report`. | Snapshot module key `tax`. | **absent** — API shipped, no UI. | **absent**. | `requirePermission(P.REPORT_READ)` on all four endpoints; no entitlement gate. | online-only | `docs/modules/tax/REGISTRY.md` (T7) |
| tax-bracket-sets | none (payroll-owned) | `tax_bracket_set` | `tax` | None. Registry entry only (`registry.ts` MODULES.tax_bracket_set); no API routes and no UI. | `list:tax_bracket_set` (registered, unused). | Snapshot module key `tax`. | **absent** — registered for payroll; code not shipped. | **absent**. | n/a — no endpoints exist. | online-only | `docs/modules/tax/REGISTRY.md` (payroll scope) |

## Findings for the P0 gate

1. **Dead sidebar entry (accounting).** MODULES.accounting.sidebar advertises
   `/accounting`, but apps/web has no accounting route. The new resolver must
   classify the accounting destination as planned/absent, never shipped, until
   real pages exist (plan section 4: "Accounting: pages only when actually implemented").
2. **API entitlement gap (accounting and tax).** Neither module's routes or
   services check the organization entitlement snapshot; enforcement is
   resource-permission only. Per SPEC.md §2.5 (critical gap) and §7.5, suite
   gates must be added and coordinated with the SaaS SPEC/PROGRESS before these
   destinations are released. Hiding navigation is not API enforcement.
3. **Sidebar gate asymmetry.** `tax_code` sets `requiresModuleEnabled: true`
   (hidden when the module is disabled); `accounting` does not (visible on
   permission alone, despite the module possibly being off). See
   `apps/server/src/api/modules/sidebar/sidebar.service.ts` getForUser.
4. **No client-side permission gate on the tax page.** `tax-page.tsx` renders
   without checking permissions; the server enforces per endpoint. Cosmetic
   hiding follows apps/web conventions.
5. **Tax has no mobile presence** and no offline read/write surface; both
   destinations are online-only until apps/mobile implements and tests screens.
6. **Free-plan Tax independence.** Tax is a standalone product module
   (`product: "tax"` on all tax resources, D-TAX-9) and must not depend on
   Accounting being enabled (SPEC §2.3, TEST-PLAN §5 "Tax is not dependent on
   Accounting").

No deviation from SPEC.md was needed for this audit; nothing here changes
application behavior.
