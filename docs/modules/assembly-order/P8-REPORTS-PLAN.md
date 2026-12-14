# P8 reconciliation and reports plan

Owner standing direction: follow the planned lane, dev only. Plan doc first, then one small PR
per slice, each with its own tests. Issue #651 tracks P8-01.

Source of truth: SPEC section 10 (views and reports, invariants I1 to I6), AC15 (invariants hold
after every scenario), AC17 (trace), and `PROGRESS.md` P8-01 and P8-02. Server side is done
through P6-01 (#589) and P7 (#601): posting, reverse, the order read and the forward trace
endpoint all exist on dev.

## What already exists (checked on dev, 2026-12-04)

| Need | Where it is | Reuse |
|---|---|---|
| Read-only invariant endpoint | `inventory-costing/reports/reports.routes.ts` (`/inventory-costing/reconciliation`) | Same shape: contracts schema, repository, service, route, `read:*` permission |
| Invariant runner and offender rows | `inventory-costing/reports/reports.service.ts` (`toResult`, `InvariantRows`, `ledgerInvariant`) | Same result contract: `{ id, title, status, offenderCount, offenders }` |
| Nightly job | `inventory-costing/worker-wiring.ts` (`COSTING_RECONCILIATION_CRON = "47 3 * * *"`, `createCostingScheduled`) | Same shape: cron constant, `false` for other crons, log only, never write |
| I6 stock versus ledger | inventory-costing I1 and I7 (`ledgerInvariant`) | Call it; do not reimplement stock reconciliation in assembly |
| Forward batch trace | `GET /assembly-orders/{id}/trace` (P7-02) | R4 reads it; no new endpoint |
| Permission | `read:assembly-order` (`assembly-order.permissions.ts`) | All P8 reads use it; no new permission key |
| Audit | activity log on post and reverse | Reports and the job stay read only, no audit rows |

## Invariants (SPEC section 10)

All six read only, scoped to one organization, and return offenders with a reference so a failure
names the order or the layer, not just a count.

| ID | Rule | Read from |
|---|---|---|
| I1 | For each POSTED order: sum of consumption values plus additional cost equals the output layer `received_value` | assembly order lines, consumptions, output layer |
| I2 | Sum of consume quantities per item equals the consume movement quantity; the produce movement quantity equals the output base quantity | consumptions, stock movements |
| I3 | Sum of `inventory_cost_allocations` on the consume lines equals the sum of consumption values | allocations, consumption rows |
| I4 | The journal total equals additional cost and is balanced; no journal exists when additional cost is zero | journal entry and lines |
| I5 | A REVERSED order leaves every touched layer at its pre-post remaining quantity and value, and the journal pair nets to zero | layers, allocations, journal pairs |
| I6 | `inventory_items.on_hand_qty` equals the movement ledger for the touched items and batches | inventory-costing `ledgerInvariant` |

AC15: one test helper (`assertAssemblyReconciled(orgId, orderIds)`) asserting I1 to I5 for the
orders a scenario touched, plus I6 through the existing stock check. Called at the end of every
post and reverse integration test case, so a regression fails the scenario that caused it, not a
later job run.

## Endpoints

| Slice | Endpoint | Notes |
|---|---|---|
| S2 | `GET /organizations/{orgId}/assembly-orders/reconciliation` | Runs I1 to I6, read only, `read:assembly-order` |
| S4 | `GET /organizations/{orgId}/assembly-orders/reports/orders-summary` | R1: counts and total cost per status and per warehouse for a date range |
| S4 | `GET /organizations/{orgId}/assembly-orders/{id}/cost-breakdown` | R2: materials by component, additional cost by type, cost per output unit |
| S4 | `GET /organizations/{orgId}/assembly-orders/reports/component-usage` | R3: component usage by item and period, planned versus actual from `planned_base_qty` (yield variance) |
| S5 | none | R4 wires the existing trace endpoint into the web views |

Paging follows the existing reports convention (`limit` default 50, max 200, `offset`). Money is
returned in minor units as strings, the same as the order reads.

## Slices and PR order

| Slice | Content | Done when |
|---|---|---|
| S1 | This plan and the `PROGRESS.md` update | Reviewed, merged |
| S2 | Contracts schemas, repository, service, route for the reconciliation endpoint; the AC15 helper wired into the post and reverse integration tests | AC15 green in CI, unit spec covers each invariant pass and fail |
| S3 | `assembly-order/worker-wiring.ts` with `ASSEMBLY_RECONCILIATION_CRON = "13 4 * * *"` (after the costing check at 03:47), `checkAllOrganizations`, log only | Worker spec: other crons ignored, failures logged, nothing written |
| S4 | Reports R1 to R3 | Unit and integration tests per report, OpenAPI regenerated |
| S5 | Web views: reconciliation result and the three reports, in the assembly feature, per the module anatomy and the screenshot rule | Inspected screenshots, en and ar, light and dark, desktop and mobile |
| S6 | P8-02: `docs/features/REGISTRY.md`, `docs/FEATURE-TRACKING.md` section 4, `docs/TESTING-PLAN.md`; sidebar seed and post-deploy smoke | Docs updated, gate 8 |

Each slice is its own branch off dev and its own PR, `Refs #651`. Rebase before review. No slice
needs a migration: every read in P8 is over tables that already exist. If a query turns out to be
too slow on a large organization, propose an index in its own PR with the measurement, rather
than adding one speculatively.

## R5 absorbed versus actual: blocked, separate issue

SPEC section 9 wants a per-period report of absorbed cost (credits to 5600 from posted orders)
against the actual cost on the expense accounts the cost types name, and an optional period-end
close entry for over absorption. Two gaps:

1. `assembly_cost_type` has no expense account field. Cost types price a kind, a rate and a unit
   label; nothing names the account that holds the actual cost. The field, its permission and its
   picker are a separate change in the cost type module.
2. The presentation and the period-end treatment still need the accountant confirmation that SPEC
   section 9 records as pending, and the close entry writes a journal, so it needs `post:` rights
   and an open period.

R5 therefore gets its own issue after the owner and the accountant settle those two points. It is
not built silently inside a reports PR.

## Not in this scope

- Post-deploy sidebar seed and smoke (P8-02): these run against a deployed environment. Bot-003
  has no production access, so the seed and the smoke go to whoever deploys.
- Any write path. P8 is read only apart from the future close entry in R5.

## Gate 8

Gate 8 passes when AC15 is green in CI for the post and reverse scenarios, the reconciliation
endpoint and the three reports are documented in the generated OpenAPI, the nightly job is wired
and specced, and the P8-02 docs are updated. Until then phase 8 stays open in `PROGRESS.md`.

## en/ar and locale notes

- Report titles, column headers and invariant titles are contract locale keys in en and ar, in
  `packages/contracts/src/assembly-order/locales`; `sync:i18n:check` stays clean (AC16).
- Server error strings go through the module intl locales like the rest of the module.
- Numbers and dates render through the existing formatters; RTL check on the report tables.
