# PROGRESS: Assembly Cost Type

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Last updated | 2026-11-30 |
| Current phase | Phase 2 built, in review (PR #316) |
| Tasks done | 2 / 4 |
| Gates passed | 0 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and the SPEC. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable

## Blocked by
Inventory costing (weighted average and cost integrity): [`../inventory-costing/PROGRESS.md`](../inventory-costing/PROGRESS.md). Assembly implementation starts after its gate 6. Documentation and decisions can continue. Phases 2 and 3 (cost type, BOM) do not depend on gate 6 (owner, Nov 30).

## Next action
> PR #316 merged to dev on 2026-11-30. Q12 is confirmed by the owner (2026-12-01): seed Labor and Overhead for every organization, editable. The lazy seed runs on the first list or create per organization, so organizations that already exist get the defaults too. Remaining: run the sidebar seed after deploy (SPEC 13.2).

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Close Q4 and Q12, run SPEC section 13 checks | Decision log and verification log filled | [x] |
| P2-01 | Contracts, registry, locales, schema, migration, default rows and backfill | AC3 | [x] |
| P2-02 | Repository, service, routes, audit | AC1, AC2 | [x] |
| P2-03 | Web list, dialog, inline shortcut | AC4 | [x] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| Q4 | One absorbed account for all kinds | answered (README: 5600 account) | recorded in assembly README batch 1 · 2026-11-27 |
| Q12 | Seed Labor and Overhead | answered: yes, seed both, editable (assembly README section 5, DECIDED) | recorded 2026-12-01 (owner, WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |

## Deviations
- Activate/deactivate goes through `PATCH` `isActive` (SPEC section 8: through update); the separate `/activate` `/deactivate` endpoints from section 6 are not built.
- Defaults are seeded lazily and idempotently on first list/create per organization (payment-term `ensureSystemTerms` pattern) instead of by a backfill migration. Seeded rows carry a `code` and cannot be deleted (`ASSEMBLY_COST_TYPE_DEFAULT_PROTECTED`); a custom row with the same name blocks a re-seed.
- Migration numbered 0058. dev took 0055 (crm_opportunities); the returns stack regenerated as 0056 (purchase return) and 0057 (credit note); this branch is stacked on the returns stack until it merges.
- P2-03 is a plain list page with an inline form row (no separate dialog), matching the payment-terms page pattern; the inline shortcut in BOM lines lands with the BOM (phase 3).

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-30 | P2-01 | `pnpm --filter @avuny/contracts build`, `pnpm --filter @avuny/db build`, drizzle-kit generate | 41 modules, migration `0058_assembly_cost_type.sql`, re-run reports no schema changes |
| 2026-11-30 | P2-01 | `npx vitest run src/assembly-cost-type` (contracts) | 3 passed (locale parity) |
| 2026-11-30 | P2-02 | `npx vitest run assembly-cost-type.service.spec.ts` (server) | 9 passed |
| 2026-11-30 | P2-02 | `tsc -p tsconfig.build.json --noEmit` (server) | only the pre-existing dev error in `billing/billing.service.ts` |
| 2026-11-30 | P2-03 | `tsc -b --noEmit`, eslint (web) | clean |
