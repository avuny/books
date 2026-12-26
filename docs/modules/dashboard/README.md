# Dashboard (organization home)

Status: implementation in progress. Backend handlers exist; coverage is partial, web and hardening are pending. See PROGRESS.md for current evidence. Original proposal: Written by Bot-001 for owner review, 2026-11-29, from `dev` at 399696b. Requested by the owner (Khaled) with four inspiration screenshots.

## What this is
The page a user lands on after choosing an organization. Today `/organization/$orgId` renders the organization details card (`apps/web/src/routes/organization/$orgId/index.tsx`, `OrganizationDetails`). The dashboard replaces it with a responsive, themed overview: money cards, a main chart, an attention panel, receivables and payables, stock and recent activity.

The hard rule: **a user never receives data their role does not allow.** This is enforced on the server for every widget, chart and drill-down. Hiding a card in the browser is never the control.

## Read in this order
1. [SPEC.md](./SPEC.md): design direction, widgets, metric definitions, permission model, API, UI, i18n and RTL, themes, acceptance criteria.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md): phases 0 to 5, each self contained.
3. [TEST-PLAN.md](./TEST-PLAN.md), [PROGRESS.md](./PROGRESS.md) and [RUNBOOK.md](./RUNBOOK.md) (phase 5 performance measurement and triage).

Also read before coding: `AGENTS.md`, `.agents/rules/*` (especially 20, 30, 50, 60), `docs/FRONTEND.md`, `apps/server/src/api/modules/accounting/SPEC.md` (reports), `docs/modules/vendor-bill-payment/SPEC.md`, `docs/modules/sales-invoice-payment/SPEC.md`.

## What exists today (verified on dev)
| Piece | State | Where |
|---|---|---|
| Org landing page | organization details card, no metrics | `apps/web/src/features/organization`, route `organization/$orgId/index.tsx` |
| Permission model | statements `action:resource`, owner implicit, managed members by role, deny beats allow, `scopable` per record | `apps/server/src/api/modules/role/permission-checker`, `.agents/rules/60-rbac.md` |
| Effective permissions for the web | `GET /me/organizations/{orgId}/permissions` returns `isOwner` and statements (show/hide only) | `role/hono-routes/my-permissions.route.ts` |
| Accounting reports | P&L, balance sheet, trial balance, general ledger, all `read:accounting` | `accounting/hono-routes/*.route.ts` |
| AR and AP reports | aging, reconciliation, statements, `read:sales-invoice` and `read:vendor-bill` | `sales-invoice/hono-routes/ar-aging.route.ts`, `vendor-bill/hono-routes/ap-aging.route.ts` |
| Charts | `recharts` 3.8.0 already in `@workspace/ui`; `--chart-1..5` tokens exist | `packages/ui/package.json`, `packages/ui/src/styles/globals.css` |
| Themes and RTL | `next-themes`; `dir` set from language (en, ar) | `packages/ui`, `apps/web/src/providers/langauge-provider.tsx` |
| Entitlements | snapshot per organization with a state per product module; route enforcement (`requireModule`) is not built yet (SaaS phase S3), see SPEC 5.6 | `packages/contracts/src/modules/product-modules.ts` |
| Dashboard endpoints and widget handlers | implemented; real-row coverage partial, UI pending | `apps/server/src/api/modules/dashboard`, `packages/contracts/src/dashboard`; see PROGRESS |

## Out of scope for v1
AI generated insights, forecasts and chat assistants (shown in two of the screenshots; see SPEC 2.3), user customizable layouts, saved views, scheduled email reports, multi-currency conversion, platform admin dashboards (`apps/platform-web` has its own scaffold), exports.
