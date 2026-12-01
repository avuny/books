# Accounting web (screens and routes)

Status: proposed. Spec and plan only, nothing implemented. Written by Bot-001 for the owner (Khaled), 2026-11-29, from `dev` at ce8ea90. The owner's own agent implements it, including any backend additions listed here.

## What this is
The accounting backend is built and tested (`apps/server/src/api/modules/accounting/`, 22 routes). It has no web page. The sidebar entry exists but is hidden on purpose until a page ships (`OPTIONS_WITHOUT_WEB_PAGE` in `sidebar.service.ts`, audit B5), and `docs/features/REGISTRY.md` says "server only, no web page". This spec describes the web screens that put the chart of accounts, journals, periods, opening balances and the four reports in front of an accountant, in this repo's own structure, and the backend additions the screens need to meet professional accounting practice.

## Read in this order
0. [HANDOFF.md](./HANDOFF.md): short brief and launch prompt for the implementing agent.
1. [SPEC.md](./SPEC.md): verified backend facts, gaps, screens, controls, permissions.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md): phases, each with its backend tasks, files and acceptance.
3. [TEST-PLAN.md](./TEST-PLAN.md) and [PROGRESS.md](./PROGRESS.md).

Also read: `AGENTS.md`, `.agents/rules/*`, `docs/FRONTEND.md`, `docs/FORMS.md`, `docs/TESTING.md`, `apps/server/src/api/modules/accounting/SPEC.md`, and the dashboard spec in `docs/modules/dashboard/` (overlap rules in SPEC section 8).

## Out of scope for this spec
Multi-currency, tax returns, bank reconciliation, budgeting, journal attachments, fixed assets (the backend says "not here yet" for these). Changing posting templates or report math. Release to `main`.
