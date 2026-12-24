# PROGRESS — Operational Branches

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-12 |
| Status | Planned; repository baseline verified. The B0-07 transfer-costing evidence is merged on `dev` and the B0 packet is awaiting owner sign-off |
| Current phase | B0 — policy and repository preflight |
| Tasks done | 7 / 48 (read-only discovery and documentation; B0-07's transfer-costing evidence is merged, but B0-05's route-level audit is recorded in revision 6; the packet as a whole stays partial until the owner signs it off) |
| Gates passed | 0 / 9 |

## Delivery tracking

- Overall: [Shared ERP Foundations tracker #653](https://github.com/avuny/books/issues/653)
- Module tracker: [Operational Branches #654](https://github.com/avuny/books/issues/654)
- Contributor protocol: [docs/WORK-TRACKING.md](../../WORK-TRACKING.md)

| Phase / slice | Issue | Current status |
|---|---:|---|
| B0 — enterprise policy/preflight | [#657](https://github.com/avuny/books/issues/657) | [~] Baseline audit recorded; B0-07 transfer-costing evidence merged (`ce942354`, `7dc836ab`, `d84d9586`, `d79ee65b`); packet awaiting owner sign-off |
| B1 — branch contracts/master/MAIN | [#658](https://github.com/avuny/books/issues/658) | [ ] Not started |
| B2 — warehouse ownership/migration | [#659](https://github.com/avuny/books/issues/659) | [ ] Not started |
| B3 — member scope/API enforcement | [#660](https://github.com/avuny/books/issues/660) | [ ] Not started |
| B4 — Inventory/transfers/costing | [#661](https://github.com/avuny/books/issues/661) | [ ] Not started |
| B5-SALES — Sales/Purchasing/fulfillment | [#662](https://github.com/avuny/books/issues/662) | [ ] Not started |
| B5-ARAP — Customer/Vendor Payment allocations | [#663](https://github.com/avuny/books/issues/663) | [ ] Not started |
| B5-PEOPLE-ASSETS-TAX — Expenses/Payroll/Assets/Tax | [#664](https://github.com/avuny/books/issues/664) | [ ] Not started |
| B6 — shared branch UX across ERP | [#665](https://github.com/avuny/books/issues/665) | [~] Read-only integration matrix and test plan: [B6-UX-INTEGRATION-MATRIX.md](./B6-UX-INTEGRATION-MATRIX.md). Slice 1: unconnected shared-shell branch-context selector seam (`apps/web/src/features/branch-context-module`) behind a typed provider — loading/error/none/single/multiple states, en/ar + RTL tests; provider wiring waits on B1 (#658) contracts and B3 (#660) member scope. Slice 2: unconnected Settings → Operational Branches management seam in the same module — list with default/inactive markers, create/edit/deactivate/make-default entry points, server-resolved blockers and warehouse/member assignment views behind a typed provider, loading/error/empty/permission-denied states, en/ar + RTL tests; provider wiring waits on B1 (#658) / B3 (#660). Slice 3: unconnected per-module branch filter/column seam in the same module — all-branches vs single-branch filter states, branch column/badge with server-supplied warehouse-derived display, loading/error/empty/permission-denied states, en/ar + RTL tests; provider wiring waits on B4 (#661) / B5 (#662–#664) per-module reads. Slice 4: unconnected Settings create/edit branch form seam in the same module — name/code fields, OD-9 descriptive type select, optional address, required-field validation and localized server-error passthrough behind a typed provider, en/ar + RTL tests; provider wiring waits on B1 (#658) contracts. Slice 5: unconnected Settings lifecycle/assignment actions seam in the same module — deactivate/reactivate/set-default confirmation with blocker preview (empty blockers rendered as no registered checks, never safe) and warehouse/member assignment toggles behind a typed provider, en/ar + RTL tests; provider wiring waits on B1 (#658) / B2 (#659) / B3 (#660). Slice 6: unconnected Settings branch audit/history seam in the same module — material changes with actor, time and previous value (missing previous value stated plainly, system actor named), loading/error/empty/permission-denied and older-entries states behind a typed provider, en/ar + RTL tests; provider wiring waits on B1 (#658) and the platform audit read. Slice 7 is the wiring slice and the last slice: it wires the slice 1–6 seams to the B1 contracts once #1307 presses, then criterion proof and close — no further seams |
| B7 — Treasury/POS branch-account integration | [#666](https://github.com/avuny/books/issues/666) | [ ] Not started |
| B8 — cross-module reconciliation/release | [#667](https://github.com/avuny/books/issues/667) | [ ] Not started |

All task issues are currently unassigned. Claim/assignment and handoff follow WORK-TRACKING.md; update this table and the issue in the same implementation PR.

## How to resume

Read root and relevant package/app AGENTS.md files, then SPEC sections 0-3 and the current implementation-plan phase. Continue at Next action. A checkbox requires source/test evidence. Keep HR branch and Operational Branch separate.

## Next action

> Get the owner's B0 sign-off on [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) revision 9. The transfer-costing subtask (B0-07) is evidenced and merged; the packet as a whole is not, because the source-to-branch attribution matrix (B0-04) is recorded and the member/API scope audit (B0-05) is recorded at the route and handler level, while the read-only migration preflight (B0-08) is designed and its run sheet is merged but nothing has been run, because no database has been named and none of them was signed off. Do not read B0-07's merge as B0 acceptance, and do not close [#657](https://github.com/avuny/books/issues/657) on it.

## Enterprise-wide scope

Operational Branches is an organization-wide operating dimension. Its implementation must cover Sales, Purchasing, Inventory, AR/AP payments, Returns, Expenses, Payroll, Fixed Assets, Tax, Accounting reports and POS. POS is a downstream consumer, not a dependency or owner. The cross-module source-of-truth matrix is defined in [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md).

## Verified repository baseline

| Finding | Evidence |
|---|---|
| hr_branches exists but is HR-only | packages/db/src/schema/hr/hr-branches.ts explicitly says HR-only work units and not warehouse replacement |
| Warehouses do not have branch_id | packages/db/src/schema/warehouse/warehouse.ts |
| First physical warehouse is org default; TRANSIT is system virtual | warehouse schema/service and inventory transfer docs |
| Location belongs to one warehouse | warehouse location composite FK in warehouse.ts |
| Inventory item balance is location-level | packages/db/src/schema/inventory/inventory-item.ts |
| Batch master belongs to org + item and has no quantity/cost | packages/db/src/schema/inventory/batch.ts |
| Stock movement line stores from/to location endpoints | packages/db/src/schema/inventory/stock-movement.ts |
| Inventory Transfer owns source and destination warehouses | packages/db/src/schema/inventory/inventory-transfer.ts |
| FIFO is location/batch sensitive; WAC pool is org-wide per item | docs/modules/inventory-costing/SPEC.md |
| Journal lines have no branch dimension today | packages/db/src/schema/accounting/journal-entries.ts |
| POS currently has no register/branch context | packages/db/src/schema/sales/pos-sale.ts and pos-sale service |

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| B0 | Policy and repository preflight | Owner policy + migration preflight approved | [~] #657 — baseline plus merged B0-07 evidence; not signed off |
| B1 | Branch contracts and master | Service/registry tests pass | [ ] #658 |
| B2 | Warehouse ownership and MAIN migration | Stock remains unchanged | [ ] #659 |
| B3 | Member branch scope and API enforcement | Cross-branch API tests pass | [ ] #660 |
| B4 | Inventory/transfers/costing | Stock/cost reconciliation passes | [ ] #661 |
| B5 | Sales/Purchasing, AR/AP, people/assets/tax attribution | Branch reports reconcile | [ ] #662-#664 |
| B6 | Shared branch Settings/context across ERP | Web e2e/RTL tests pass | [~] #665 — selector seam slice 1 (unconnected provider); Settings/filters await B1/B3 |
| B7 | Treasury/POS branch-account integration | Cross-domain scope/reconciliation passes | [ ] #666 |
| B8 | Migration hardening and release | Legacy migration/access check signed | [ ] #667 |

## B0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| B0-01 | Define Organization versus legal entity versus branch | V1 assumption stated and owner-reviewed | [x] |
| B0-02 | Audit HR branch and warehouse distinction | Exact schema facts recorded in SPEC §2 | [x] |
| B0-03 | Audit location-level inventory, batch, movement and costing baseline | Exact source paths and non-duplication rules recorded | [x] |
| B0-04 | Build source-document branch attribution matrix | Each transaction type has authoritative branch source | [x] [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) section 4: every document table on `dev` `f7278c98` has a source or an explicit unassigned/not-yet-supported status, each row cited by path. Owner review is part of the packet |
| B0-05 | Audit member/access scope and role semantics | organization_users + RBAC plan recorded | [x] [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) sections 6, 11 and 11 revision 3: the membership and permission model, the enforcement split (route middleware vs service `can()`), the offline-sync channel as a second read and write path (G3), the per-module route inventory, and a category matrix over all 756 route declarations in 68 modules on `dev` `df002263` — 9 export paths in two modules, 27 report paths in nine, and no path-identifiable aggregates, which is why B3 reads handlers |
| B0-06 | Audit POS/Treasury cash account requirements | Register and payment-account relationship recorded | [x] Facts in [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) sections 2 and 5: a cash account is a marked GL account with one default receipt and one default payment, a POS sale is a workflow record that creates the ordinary documents and payment, and there is no register, shift or till anywhere. OD-2 is answered - recorded at #657 comment 7474676831 and quoted in [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) section 9: nullable branch plus a branch-availability table, decided at B7 |
| B0-07 | Reconcile inventory transfer/costing code with specs | FIFO and WAC paths evidenced by tests | [x] [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) section 12 revisions 3 and 4: the database cases are merged (#1278, #1300, #1302, #1308), G4 and G5 are closed, and F7 is answered - the `it.fails` case asserts a per-location TRANSIT layer that R33 and AC7 forbid for a pool-valued item, with the recommended inversion written down for the costing lane |
| B0-08 | Read-only migration preflight | Design recorded; no writes | [~] [B0-PREFLIGHT.md](./B0-PREFLIGHT.md) section 7 with revisions 3 and 4: ten read-only statements - the nine per-organization outputs plus the multi-warehouse document query across eight document families - each inside `BEGIN READ ONLY` with a 60s statement timeout and counts-only output. **Unrun** - no database has been named (#1206 7659972493) |

## Decision log

| ID | Decision | Status | Reason |
|---|---|---|---|
| BR-01 | Operational Branch is separate from hr_branches | Baseline | HR schema explicitly says HR-only |
| BR-02 | One physical warehouse belongs to one operational branch | Proposed | Avoid shared warehouse ownership ambiguity |
| BR-03 | Warehouse/location determines stock branch | Proposed | Preserve location-level inventory model |
| BR-04 | Batch master is shared across branches | Baseline | Batch belongs to org/item, quantities live at locations |
| BR-05 | TRANSIT remains org-wide and branch-neutral | Proposed | Transfer document has source/destination ownership |
| BR-06 | WAC stays organization-wide per item | Baseline | Preserve current costing policy |
| BR-07 | Branch scope is separate from RBAC, entitlement and mode access | Proposed | Distinct security questions |
| BR-08 | Existing physical warehouses backfill to MAIN before remapping | Proposed | Preserve all existing inventory and routes |
| BR-09 | Warehouse branch ownership becomes immutable after use | Proposed | Do not rewrite historical attribution |
| BR-10 | Existing unknown journal attribution remains unassigned | Proposed | Do not fabricate historical branch dimensions |

## Deviations

None.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | HR and Warehouse | Read-only inspection of hr-branches.ts, warehouse.ts and org-structure contracts | HR branch is not suitable as operational branch |
| 2026-12-04 | Inventory baseline | Read-only inspection of inventory item, batch, stock movement, transfer and costing specs | Location-based stock design can derive branch through warehouse |
| 2026-12-04 | Accounting / POS | Read-only inspection of journal line schema and pos-sale schema/services | No branch dimension or register/branch context exists |
| 2026-12-04 | Documentation | SPEC, plan, progress and test plan authored | Documentation only; no code/schema/API or tests changed |
| 2026-12-07 | B6 planning | Read-only audit of shell, routes, list components, server list routes and query schemas on `dev` `dbc6f59dbd`; owner-confirmed B1/B6 boundary and OD-7 to OD-9 recorded in B6-UX-INTEGRATION-MATRIX.md | Documentation only; no code, schema, API or tests changed |
| 2026-12-07 | B6 reconciliation | Diffed the B6 matrix against the merged `B1-PLAN.md` section 5.1 and `B4-PLAN.md` (#941): movement rows carry two branches, warehouse-location tree and lookup routes take the filter, costing reports are API-only with no web surface, the five B4 error codes and the fail-open warehouse usage guard (#944) are recorded | Documentation only; no code, schema, API or tests changed |
| 2026-12-12 | B0-06 cash accounts and POS | Read-only schema pass on `dev` `64eedeca`: `accounting/payment-accounts.ts` (kind cash/bank/clearing, one default receipt and one default payment per org, no branch) and `sales/pos-sale.ts` (idempotent workflow record, no register, shift or till), recorded in B0-PREFLIGHT sections 2 and 5 | Documentation only; no code, schema, API or test changed, no database written |
| 2026-12-11 | B0-04 attribution matrix | Read-only schema pass on `dev` `f7278c98`: every `pgTable` in `packages/db/src/schema` classified, six document types added to the matrix (inventory adjustment, assembly order, sales return, purchase shipment, purchase receipt run, reconciliation) plus supplier credit notes and inventory reservations, each row cited by path, no `branch` column anywhere outside `hr/` | Documentation only; no code, schema, API or test changed, no database written |
| 2026-12-11 | B0-07 transfer costing | Read-only re-check of `dev` `b004aa71`: the merged test file's eight cases (seven plain, one `it.fails` for F7), the four merge commits contained in `dev` (`ce942354`, `7dc836ab`, `d84d9586`, `d79ee65b`), the heads that merged green on every code check (`786a4855`, `a7e25256`, `c9a0c627`, `fc68561e`), and `dev` `b004aa71` at 12 check-runs and 0 failures | Documentation only; no code, schema, API or test changed, no database written |
