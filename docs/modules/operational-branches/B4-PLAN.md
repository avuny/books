# B4 inventory, warehouse and transfer integration plan (#661)

|          |                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------ |
| Phase    | B4, Inventory / warehouse / transfer / costing integration                                              |
| Author   | avuny-agent-010                                                                                         |
| Baseline | `dev` at `78247160`                                                                                     |
| Type     | Plan only. No schema, SQL, migration journal, snapshot, code or test file is created by this document.  |
| Gate     | B1 to B3 contracts merged and accepted, `dev` green, and the owner migration sequence on #479 open.     |
| Evidence | [B0-PREFLIGHT.md](./B0-PREFLIGHT.md), [B1-PLAN.md](./B1-PLAN.md), [SPEC.md](./SPEC.md)                   |

Names below are proposals. Each follows an existing convention cited by path. Anything the repository or the owner has not decided is listed in section 9 as an open assumption, not as a decision.

## 1. Scope

In: branch derivation for warehouses, locations, stock projections and batch-location quantities; branch filters and derived branch fields on the inventory, warehouse, location, transfer, movement and costing read surfaces; source and destination branch validation across the whole transfer lifecycle; branch coverage for member scope on REST, reports and offline sync; the reconciliation and branch-valuation read surface; English and Arabic errors; the test matrix.

Out: `warehouses.branch_id` and the MAIN mapping (B2), member scope storage and the resolver itself (B3), branch contracts and the branch master (B1), source-document attribution for Sales, Purchasing, AR/AP and returns (B5), Settings screens and the branch selector (B6), POS registers (B7).

## 2. Owner decisions that bind B4

| Source | Decision | Effect on B4 |
| --- | --- | --- |
| #479 comment 7474669043, OD-1 | Every physical-warehouse line on a single-branch document must resolve to that document's branch; reject before posting, never split or reattribute a posted document | Transfer is the intentional multi-branch workflow. Single-branch stock documents (adjustment, sales delivery, purchase receipt, purchase shipment) must reject lines that resolve to more than one branch |
| Same, B2/B4 invariants | Every physical warehouse belongs to exactly one branch; all virtual warehouses are branch-neutral, TRANSIT always null | Branch is derived from the warehouse only. TRANSIT and every virtual warehouse are excluded from branch totals and from pickers |
| Same | Warehouse branch is immutable once used (posted movements, cost layers, transfers, posted stock-affecting documents, reservations, unresolved references) | B4 validates branch at create **and again at dispatch/receive**, because a draft can be edited while the warehouse is still unused. After the first posting, the pair cannot change |
| Same | FIFO layers stay location/warehouse-sensitive; WAC is one organization-wide pool per item; a branch WAC report is analytical quantity × org average cost, reconciled to the org total | B4 adds no branch dimension to costing. Branch valuation is a read model over the existing pool |
| Same, OD-6 | Journal-line branch is nullable and derived from source documents; no guessed backfill | A normal internal transfer creates no journal. B4 adds no journal writes |
| Same, OD-5 | Existing managed members migrate as ALL | B4 filters use the B3 resolver; no new scope storage |
| #657, #659 | Owner policy answers OD-1 to OD-9 | No B4 policy question remains open |

## 3. Module and route inventory

Every route below is organization-scoped and permission-checked today. "Branch work" is what B4 adds; nothing here is implemented yet.

| Module | Route file(s) | Current warehouse/location input | Branch work |
| --- | --- | --- | --- |
| warehouse | `apps/server/src/api/modules/warehouse/hono-routes/` (9 routes: `listWarehouses`, `getWarehouse`, `createWarehouse`, `updateWarehouse`, `listWarehouseOptions`, `reactivateWarehouse`, `setDefaultWarehouse`, `deleteWarehouse`, `deactivateWarehouse`) | none | derived `branchId` on DTOs, `branchId` filter on list and options, scope check on every route, virtual warehouses excluded from options |
| warehouse-location | `warehouse-location/hono-routes/` (15 routes, `listWarehouseLocations` … `getWarehouseLocationTree`) | `warehouseId` per route | derived `branchId` through the parent warehouse, `branchId` filter, scope check, tree and lookup routes included |
| inventory-transfer | `inventory-transfer/hono-routes/index.ts` (8 routes: `createInventoryTransfer`, `updateInventoryTransfer`, `deleteInventoryTransfer`, `getInventoryTransfer`, `listInventoryTransfers`, `listInventoryTransferOptions`, `cancelInventoryTransfer`, `reverseInventoryTransferReceipt`) | `sourceWarehouseId`, `destinationWarehouseId`, per-line locations | `sourceBranchId`/`destinationBranchId` returned and filterable, `isInterBranch` per row, branch validation on create/update/dispatch/receive, scope check on both sides |
| inventory-adjustment | `inventory-adjustment/hono-routes/` (10 routes) | `warehouseId` on list, per-line locations on write | single-branch rule on posting, derived branch, filter, scope |
| stock-movement | `stock-movement/hono-routes/` (`listStockMovements`, `listStockBalances`, `getItemStock`) | `warehouseId`, `locationId`, `itemId` filters (`packages/contracts/src/stock-movement/schemas.ts:132-134`) | derived `branchId` per row and filter; balances aggregate through warehouse |
| batch | `batch/hono-routes/` (`listBatches`, `createBatch`) | none | derived branch presence through `inventory_item_batches` → `inventory_items.warehouse_id` |
| inventory-reservation | no routes; port only (`inventory-reservation/index.ts`) | `warehouseId` in its internal port | reserve/release paths must pass the same scope check as REST |
| sales-delivery | `sales-delivery/hono-routes/` (7 routes) | `warehouseId` per line (`packages/contracts/src/sales-delivery/schemas.ts:44`) | single-branch rule on post, derived branch, scope |
| purchase-receipt | `purchase-receipt/hono-routes/` (7 routes) | `warehouseId` per line (`packages/contracts/src/purchase-receipt/schemas.ts:64`) | same |
| purchase-shipment | `purchase-shipment/hono-routes/` (7 routes) | `warehouseId` per line | same |
| inventory-costing | `inventory-costing/hono-routes/` (2 routes) and `inventory-costing/reports/reports.routes.ts` (4 routes: `getInventoryCostingValuation`, `getInventoryCostingReconciliation`, `getInventoryCostingLedger`, `getInventoryCostingLegacyReview`) | `warehouseId` on valuation only | branch filter and derived branch on valuation and reconciliation; the ledger has no warehouse filter today |

### 3.1 Offline sync is a second read channel

`apps/server/src/api/modules/sync/sync.powersync.ts` defines four streams. Every one filters by `auth.parameter('org_id')` only:

- `sync_stock` publishes `stock_movements` (`id, org_id, type, posted_at, source_type, source_id`) and `stock_movement_lines` (`id, org_id, movement_id, item_id, from_location_id, to_location_id, quantity`) for the whole organization.
- `sync_reference` publishes items and parties only. Warehouses and warehouse locations are **not** synced at all, so the phone cannot even resolve `from_location_id` to a warehouse locally.
- `sync_documents` publishes invoices, customer payments and `sales_deliveries` with no warehouse or branch column.

Consequence for B4 and B3: a member restricted to one branch receives the whole organization's stock movements on the device. A REST-only branch filter therefore leaks stock through sync. B4's sync work is to add the branch dimension to what the streams publish (a warehouse or branch column the phone can filter on) and to apply the same resolver to `getSyncBootstrap` and the PowerSync token/stream selection, not only to REST lists.

## 4. Branch derivation

One path only: `warehouse.branch_id` (added by B2). No branch column is added to `warehouse_locations`, `inventory_items`, `inventory_item_batches`, `stock_movements`, `stock_movement_lines`, `batches`, transfers or any projection, per the owner's B2/B4 invariants and SPEC 3.3.

- Location branch: `warehouse_locations.warehouse_id` → `warehouses.branch_id`.
- Projection branch: `inventory_items.warehouse_id` is already a column, so one hop.
- Batch-location branch: `inventory_item_batches.inventory_item_id` → `inventory_items.warehouse_id`.
- Movement branch: `stock_movement_lines.from_location_id` and `to_location_id` → location → warehouse. A movement can therefore have two branches; the row exposes both and filters on either.
- Transfer branch: the transfer document's `source_warehouse_id` and `destination_warehouse_id`.
- Costing: no branch. Valuation and reconciliation are filtered by branch through the warehouse, and a branch WAC figure is `quantity × organization average cost`, never a branch pool.

## 5. Transfer lifecycle and branch validation

Current behavior (`inventory-transfer.service.ts`): `buildLines` validates each line location against the named warehouse, and the only same-endpoint guard is `INVENTORY_TRANSFER_SAME_LOCATION` (`service.ts:127`). There is no same-warehouse and no branch check today.

| Step | Today | B4 |
| --- | --- | --- |
| create / update | locations validated against the warehouses | + both warehouses must be physical, active and inside the actor's branch scope; + derived branches recorded in the response; same-warehouse-different-location stays allowed |
| dispatch (DRAFT → IN_TRANSIT) | moves stock source → TRANSIT location | + re-validate branches (a draft may have been edited while the warehouse was still unused); + refuse if either warehouse became virtual, inactive or out of scope since create |
| receive (partial allowed) | TRANSIT → destination location | + destination must still resolve to the same branch as at dispatch, otherwise `TRANSFER_BRANCH_CHANGED` |
| returnToSource | TRANSIT → source locations | + source branch unchanged |
| closeShort (lost in transit) | TRANSIT → write-off movement, no journal | + branch of the write-off is the source branch; still no journal |
| reverseReceipt / reverseDispatch | reverses the posting | + same branch re-validation, no branch rewrite of the posted document |
| cancel / delete | draft only | unchanged, plus scope check |

Same-branch and inter-branch transfers are both allowed. Branch mismatch is only an error where the owner made it one: a single-branch document with lines in two branches (OD-1). For a transfer, a mismatch between the document and the warehouses it names is the error, never the existence of two branches.

## 6. Member branch scope coverage

B3 owns the resolver. B4 must call it on every surface that can return stock, warehouse or transfer data:

- REST list, get and options routes in section 3, including the tree, lookup and bulk routes in warehouse-location.
- Aggregates: branch totals must exclude hidden branches entirely, not merely zero them in a filtered list. A total that silently includes an unauthorized branch leaks its existence through arithmetic.
- Reports: `getInventoryCostingValuation`, `getInventoryCostingReconciliation`, `getInventoryCostingLedger`, `getInventoryCostingLegacyReview`, plus any export that reads them.
- Offline sync: bootstrap, token and stream queries (section 3.1).
- Internal ports that write stock on behalf of another module: `inventory-reservation`, `sales-delivery`, `purchase-receipt`, `purchase-shipment`. A scope check only on the REST entry point is bypassed when another module calls the port.

## 7. Costing invariants B4 must not break

Read from `apps/server/src/api/modules/inventory-costing/` on `dev`:

- `valuation-engine.ts` `move()` returns `{ movedQuantity, totalValueMinor: 0n }` for WAC and writes no entry, so an internal transfer changes no value and no journal. FIFO `move()` consumes layers at the source and writes inherited layers at the destination, keeping `receivedAt` and origin.
- `packages/contracts/src/inventory-costing/reports.ts:48` already documents that WAC pools are organization-wide and are therefore left out of a warehouse view. A branch WAC report must follow that: analytical only.
- `CostLedgerQuerySchema` has no warehouse or branch filter, so the ledger today cannot be scoped at all.
- Existing tests: `inventory-costing.transfer.spec.ts`, `wac-strategy.spec.ts`, `inventory-costing.wac.int.test.ts`, `valuation-engine.spec.ts`. They use fakes and a stub cost port; none of them runs a real database transfer across two branches. B0 gap G4 records the same finding.

## 8. Proposed contract additions

Following the B1 conventions in `B1-PLAN.md` section 2. These are additions to existing schemas, not new contracts, and B1 must not be asked to carry them:

| Contract | Change |
| --- | --- |
| `packages/contracts/src/warehouse/schemas.ts` | `branchId` (nullable, null for virtual) plus `branchCode`, `branchName` on DTOs; `branchId` on the list query and options query |
| `packages/contracts/src/warehouse-location/schemas.ts` | derived `branchId`, `branchCode` on DTOs; `branchId` on the list and options queries and on the tree query |
| `packages/contracts/src/inventory-transfer/schemas.ts` | `sourceBranchId`, `destinationBranchId`, `isInterBranch` on the DTO; `sourceBranchId` and `destinationBranchId` on `InventoryTransferOffsetListQuerySchema` (separate filters, not one "either side" field) |
| `packages/contracts/src/stock-movement/schemas.ts` | `branchId` on movement, balance and item-stock rows; `branchId` filter on the history, balance and item-stock queries |
| `packages/contracts/src/inventory-adjustment/schemas.ts` | `branchId` on the DTO and list query |
| `packages/contracts/src/sales-delivery`, `purchase-receipt`, `purchase-shipment` | derived `branchId` on the DTO; single-branch post rule |
| `packages/contracts/src/inventory-costing/reports.ts` | `branchId` on valuation, reconciliation and ledger queries; branch rows in the reconciliation response |
| New error codes | `WAREHOUSE_BRANCH_REQUIRED`, `WAREHOUSE_OUT_OF_SCOPE`, `WAREHOUSE_VIRTUAL_NOT_SELECTABLE`, `TRANSFER_BRANCH_CHANGED`, `DOCUMENT_MULTIPLE_BRANCHES`, each with an English and Arabic locale entry |

No branch id is added to a request body. Branch is always server-derived, so a client cannot assert it.

## 9. Open integration assumptions

| # | Assumption | Depends on | If wrong |
| --- | --- | --- | --- |
| A1 | `warehouses.branch_id` is nullable and null means virtual/legacy | B2 | Filter semantics change; branch totals need an "unassigned" bucket |
| A2 | B3 exposes one resolver callable from a repository with `(orgId, actorId, branchIds)` | B3 | B4 would have to filter in SQL by a scope the service passed down, and the sync path needs a separate mechanism |
| A3 | `warehouses.branch_id` is immutable once used, enforced by B2 | B2 | B4's dispatch-time re-validation becomes the only guard, which is weaker |
| A4 | No new branch column on any inventory projection | owner, fixed | A branch column would duplicate ownership and need a backfill |
| A5 | A transfer's branch context comes from its two warehouses, not from a snapshot column | owner, fixed | A snapshot would be a migration and a new source of truth |
| A6 | The offline sync streams can carry a branch or warehouse column without a client schema migration | B3, sync owner | Sync would have to stay unfiltered, and stock would keep leaking to restricted members |

One engineering finding to hand to B2 rather than assume: `apps/server/src/api/modules/shared/warehouse-usage.ts:67` creates the shared registry, and no production module calls `register(...)` on it. Only test fixtures do (`warehouse.service.spec.ts:144,206`, `warehouse-location/testing.ts:125`). With no providers registered, `warehouseUsage()` returns `hasStock: false, hasOpenDocuments: false, isReferenced: false` for every warehouse, so the "used" guard fails open. B4's reassignment rule and B2's immutability both rely on that guard. The owner's #659 decision already asks for this to be proven with a real-DB test and fixed before B2 relies on it; this is the exact call-site evidence.

## 10. Test matrix

| Invariant | Test | Level |
| --- | --- | --- |
| Branch totals reconcile to location projections | Two branches, several warehouses and locations, batches; branch sums equal the sum of location rows for on-hand, reserved, on-order and inbound in-transit; virtual warehouses excluded and reported separately | API integration, real DB |
| Stock and valuation conserved through internal transfer | Transfer between branches; organization totals for quantity and value identical before and after | API integration, real DB |
| FIFO origin and age preserved | Cross-branch transfer; inherited layers keep `receivedAt` and origin, batch id unchanged | Service and integration |
| WAC pool unchanged | Cross-branch transfer on a WAC item; pool total and organization valuation unchanged (covers B0 gap G4) | API integration, real DB |
| Uncosted FIFO fails closed | Dispatch FIFO stock with a missing layer; expect the specified failure, not a zero-cost posting (covers B0 gap G5) | API integration |
| No journal from a transfer | No journal entry and no income/expense row created by dispatch, receive, loss or reversal | API integration |
| TRANSIT stays neutral | TRANSIT never appears in branch-filtered warehouse options; its balance appears in no branch total; transfer documents carry both branches | API integration |
| Single-branch documents reject multi-branch lines | Adjustment, delivery, receipt and shipment with lines in two branches: rejected before posting | API integration |
| Scope on REST | A SELECTED member calling each route in section 3 for a hidden branch fails, and aggregates exclude it | API integration (B3 dependent) |
| Scope on sync | The same member's bootstrap and stream payloads contain no movement for a hidden branch | Integration |
| Branch immutability | Reassign a warehouse with a posted movement: refused, with the registry guard proven on a real DB | Integration (B2) |
| Locale parity | New error codes present in English and Arabic | Unit |

## 11. Migration impact

None of B4's own. It reads `warehouses.branch_id` created by B2 and adds no table, column, index or journal entry. If any part of this plan turns out to need a migration, it waits for its own slot in the #479 sequence with an independent substantive review.

## 12. Next step

When B1 to B3 merge and `dev` is green, diff this plan against the real contract names, post the diff on #661, then open one bounded PR per slice, starting with branch derivation on the warehouse and warehouse-location read surfaces. No code before the gate.
