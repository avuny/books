# B0 repository preflight: Operational Branches (#657)

|          |                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------- |
| Phase    | B0, enterprise policy and repository preflight                                                        |
| Author   | Avuny-Bot-008                                                                                         |
| Baseline | `dev` at `8d3159c6` (2026-12-07). Section 4 re-verified at `f7278c98` and section 12 at `b004aa71` (both 2026-12-11). |
| Type     | Read-only audit. No schema, migration, API or code change. Nothing here was run against any database. |
| Status   | Revision 9 for review. Not a gate sign-off. OD-1 to OD-9 are answered (section 9); the handler-level audit (B0-05) is recorded in section 6, the transfer-costing evidence (B0-07) in section 12, and B0-05's route-level matrix in section 11. Revision 7 turned B0-08's design into a read-only run sheet of nine statements and revision 8 added output 5; revision 9 closes B0-07's last item, F7, by reading it against R33, AC7 and the engine - the `it.fails` case asserts a transit layer the spec forbids, and the recommended inversion is written down rather than shipped unrun. None of the B0-08 statements has been run: no database has been named. The B0-07 database evidence is merged on `dev`; the B0 acceptance packet as a whole is not signed off. |

This file is the evidence base for B1 (#658). Policy stays in [SPEC.md](./SPEC.md) and [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md). This file adds what the repository holds today, by path, and the gaps between that and the policy. Every claim cites a file in `dev`. A statement marked **Gap** is a difference between code and policy. A statement marked **Decision** needs the owner.

## 1. Result in one page

- Operational branches do not exist in the code. A search of `packages/` and `apps/` for `operational_branch` and `organization_user_branch` finds no TypeScript reference. Nothing to migrate from, nothing to collide with.
- Stock branch can be derived through the warehouse, as the policy says. `warehouses` has no branch column, and warehouse, location, balance, movement and transfer tables all carry warehouse or location ids.
- The decided rule "one document, one branch" (Foundations 4.2) does not match the data model for six document types. Their **lines** carry a warehouse, so one document can already span warehouses. See section 4. This needs an enforcement rule at B2 and a preflight finding for existing data.
- Member scope has nothing to build on except organization membership and RBAC. Role statements have a `resource_id` field, but it names a resource instance, not a branch. See section 6.
- `payment_accounts` has no branch field. POS has no register, shift or branch. Journal lines have no dimension.
- Fixed assets and payroll have no tables. Tax tables hold codes, groups, classes and rules only. These rows are **not yet supported**, not assigned.
- Organization creation already has one idempotent seed path (`seedInventoryDefaults`). B1 can add MAIN there with the same pattern.

## 2. Existing structures

| Fact                                                               | Evidence                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HR branch is HR-only and separate                                  | `packages/db/src/schema/hr/hr-branches.ts` header comment: HR-only work units, they do not replace warehouses. Employees, leave policies and holiday calendars hold `branch_id` as a soft uuid with no foreign key (`hr-employees.ts:89`, `hr-leave-policies.ts:74`, `hr-holiday-calendars.ts:60`). |
| Organization is the tenant and the legal-entity boundary           | `packages/db/src/schema/organization/organizations.ts` (`organizations`, `organization_users`); Foundations 2.1.                                                                                                                                                                                    |
| Membership types and uniqueness                                    | `organization_users`: `type` (owner, managed, portal; immutable by trigger), one owner per org (`ux_org_one_owner`), `uq_org_users_org_id` as composite FK target.                                                                                                                                  |
| Roles are per membership                                           | `access-control/role.ts`: `organization_user_roles` union of role statements; owners need no rows.                                                                                                                                                                                                  |
| Warehouse                                                          | `warehouse/warehouse.ts`: type physical or virtual, `is_default`, `is_system`, `is_active`. One default per org (`ux_warehouse_org_default`, partial unique on `org_id`). No branch column.                                                                                                         |
| Location belongs to one warehouse                                  | `warehouse/warehouse.ts:162,189-190`: `warehouse_id` plus composite FK target `(org_id, warehouse_id, id)`.                                                                                                                                                                                         |
| Stock balance is location level                                    | `inventory/inventory-item.ts:42-43,51`: `warehouse_id` and `location_id`; unique `(org_id, item_id, location_id)`.                                                                                                                                                                                  |
| Stock movement endpoints                                           | `inventory/stock-movement.ts:110-111`: `from_location_id`, `to_location_id` on lines.                                                                                                                                                                                                               |
| Transfer owns two warehouses                                       | `inventory/inventory-transfer.ts:64-65` (header), `122-123` (lines).                                                                                                                                                                                                                                |
| WAC pool is org-wide                                               | `inventory/inventory-costing.ts:187`: `scope_warehouse_id` is null for organization-wide (v1) and is kept for a later per-warehouse scope. Unique on `(org_id, item_id, scope_warehouse_id)`.                                                                                                       |
| Batch master has no quantity                                       | `inventory/batch.ts` (org and item level). Quantities live at locations.                                                                                                                                                                                                                            |
| Item warehouse settings                                            | `item/item.ts:211,224`: per item and warehouse (`ux_item_warehouse_setting`). Branch-sensitive reorder policy would hang here.                                                                                                                                                                      |
| Reconciliation rows                                                | `accounting/reconciliation.ts:45-46`: nullable warehouse and location columns.                                                                                                                                                                                                                      |
| TRANSIT is a system virtual warehouse                              | `warehouse/warehouse.defaults.ts` (`SYSTEM_WAREHOUSES`), `is_system`.                                                                                                                                                                                                                               |
| First physical warehouse is the default and is seeded idempotently | `warehouse/warehouse.defaults.ts:108-148` `seedInventoryDefaults`: only seeds when the org has no physical warehouse, `onConflictDoNothing`. Called from `organization/organization.service.ts:44-46,121-122`.                                                                                      |
| Journal lines have no branch                                       | `accounting/journal-entries.ts`: lines carry account and amounts only.                                                                                                                                                                                                                              |
| Payment accounts have no branch                                    | `accounting/payment-accounts.ts`: `account_id`, `kind` (cash or bank), default receipt and default payment flags, one default of each per org.                                                                                                                                                      |
| Customer payment links an account and allocations                  | `sales/customer-payment.ts:42,86-92`: `payment_account_id`, `customer_payment_allocations` to invoices.                                                                                                                                                                                             |
| POS sale has no register or branch                                 | `sales/pos-sale.ts:35-51`: idempotency key, party, sales order, delivery, invoice, payment ids. No register, shift, warehouse or branch.                                                                                                                                                            |
| Expenses are HR expense claims                                     | `apps/server/src/api/modules/expenses` over `hr/hr-expense-claims.ts` and `hr-expense-claim-lines.ts` (employee, requester, category). No branch, no warehouse.                                                                                                                                     |
| Tax tables                                                         | `tax/tax-codes.ts`, `tax/tax-config.ts`: groups, classes, rules. No branch, no external registration identity.                                                                                                                                                                                      |
| Cash accounts are GL accounts marked as payment accounts | `accounting/payment-accounts.ts`: `paymentAccounts` carries `orgId`, `accountId` (composite FK to `accounts`, on delete restrict), `kind` in `cash`, `bank`, `clearing`, and `isDefaultReceipt` / `isDefaultPayment` with partial unique indexes giving one default of each per organization. No branch column, no availability table, no link to a register |

## 3. Document and warehouse columns

| Document                     | Header warehouse                         | Line warehouse                                | Note                                               |
| ---------------------------- | ---------------------------------------- | --------------------------------------------- | -------------------------------------------------- |
| Sales order                  | `sales-order.ts:76` nullable             | `:157` not null (+ `location_id`)             | Header and line can differ                         |
| Sales delivery               | none                                     | `sales-delivery.ts:127` not null (+ location) | Branch can only come from lines                    |
| Sales return                 | `sales-return.ts` none                   | `:146` nullable (+ location)                  | Credit may have no warehouse                       |
| Purchase order               | `purchase-order.ts:78` nullable          | `:160` not null (+ location)                  |                                                    |
| Purchase receipt             | none                                     | `purchase-receipt.ts:126` not null            |                                                    |
| Purchase return              | none                                     | `purchase-return.ts:109` not null             |                                                    |
| Inventory adjustment         | `inventory-adjustment.ts:117` not null   | lines carry `location_id` (`:176`)            | One warehouse per document, already                |
| Assembly order               | `assembly-order.ts:63` not null          | components `:162`, outputs `:233` not null    | Components or outputs can sit in another warehouse |
| Inventory transfer           | source and destination `:64-65` not null | lines hold source and destination locations   | Two endpoints by design                            |
| Sales invoice, credit note   | none found in schema                     | none                                          | No stock link                                      |
| Customer and vendor payments | none                                     | allocations only                              |                                                    |

**Gap G1.** Foundations 4.2 settles one branch per commercial document, carried on the header. Delivery, receipt and return have no header warehouse, and order lines carry their own warehouse. Today one posted document can touch two warehouses. While every physical warehouse maps to MAIN (BR-08) this is harmless. It becomes a violation the moment an owner maps two warehouses to two branches. B2 must either validate all line warehouses against the document branch, or the migration must refuse to map warehouses that appear together on one posted document. The read-only report in section 7 finds these documents before any mapping.

## 4. Source-document attribution status

"Rule" is the settled policy in Foundations 4.1. "Code today" is what the repository holds, cited by path at `dev` `f7278c98` (2026-12-11). "Needed" is the smallest thing the B-phases must add, without choosing for the owner.

This is a reading of the schema, table by table. It does not audit what each handler does with these columns; that is B0-05 and the B3 work. A search of `packages/db/src/schema` for a `branch` column outside `hr/` finds no table: the only hit for the word is a git branch name in a task note, `crm/crm.todo.md`. No table outside HR carries a branch column today. Every "Needed" cell is therefore about where the value comes from, never about a column that already exists.

| Domain | Rule (Foundations 4.1) | Code today, by path | Needed |
| --- | --- | --- | --- |
| Physical warehouse, location, balance, batch-location | Branch through the warehouse | `warehouse/warehouse.ts` `warehouses` has no branch column; `inventory/inventory-item.ts` `inventoryItems` keys stock on warehouse and location, and `inventoryItemBatches` hangs off that row per batch | B2: `warehouses.branch_id` |
| Stock movement, transfer | Two endpoints, TRANSIT neutral | `inventory/stock-movement.ts` `stockMovementLines` carry from and to location; `inventory/inventory-transfer.ts` `inventoryTransfers` names source and destination warehouse | B4 validation only |
| Inventory adjustment | Branch from the warehouse the adjustment names | `inventory/inventory-adjustment.ts`: `inventoryAdjustments.warehouseId` is required, `inventoryAdjustmentLines.locationId` is required | Derive from the header warehouse; validate that the line location belongs to it |
| Assembly order | Branch from the warehouse the order runs in | `inventory/assembly-order.ts`: `assemblyOrders.warehouseId` is required and `bomId` is nullable; `assemblyOrderComponents` carry their own required `warehouseId` plus `fromLocationId`; outputs, consumptions and cost lines hang off the order | Derive from the header; validate that component warehouses agree with it, which is the line-level question G1 asks |
| Sales order, quotation | Header branch, chosen by workflow | `sales/sales-order.ts`: `salesOrders.warehouseId` is nullable, `salesOrderLines` carry warehouse and location as required | B5-SALES header branch |
| Sales delivery | Derived from the issuing warehouse | `sales/sales-delivery.ts`: `salesDeliveries` has no warehouse, `salesDeliveryLines` carry warehouse and location as required | Derive and validate (G1) |
| Sales invoice, credit note | Header branch | `sales/sales-invoice.ts` and `sales/sales-credit-note.ts`: no warehouse on header or lines | B5-SALES |
| Sales return | Branch from the delivery it returns | `sales/sales-return.ts`: `salesReturns.salesDeliveryId` is required; `salesReturnLines.warehouseId` and `locationId` are nullable, with a check that `RESTOCK` requires both and `WRITE_OFF` requires both null | Derive from the delivery; validate a restock line's warehouse against it |
| Customer payment | Allocation inherits invoice branch | `sales/customer-payment.ts`: `customerPaymentAllocations` name the invoice, no branch | Snapshot at allocation |
| Purchase order, receipt, bill, supplier return | Header branch, receipt from warehouse | `purchasing/purchase-order.ts` (header nullable, lines required), `purchasing/purchase-receipt.ts` (lines carry warehouse and location), `purchasing/vendor-bill.ts` (no warehouse), `purchasing/purchase-return.ts` (lines carry warehouse and location) | B5-SALES |
| Purchase shipment | Branch from the order it ships against | `purchasing/purchase-shipment.ts`: `purchaseShipments.purchaseOrderId` is required and neither header nor lines carry a warehouse | Derive from the order |
| Purchase receipt run | No branch of its own | `purchasing/purchase-receipt-run.ts`: an idempotent run keyed on `purchaseOrderId`, recording the receipt, bill and payment ids it created; no warehouse | Inherits from the documents it creates |
| Supplier credit note | Snapshot from the bill | `purchasing/supplier-credit-note.ts`: no warehouse; `supplierCreditNoteAllocations` key on `vendorBillId` | Snapshot from the bill, the way a vendor payment does |
| Vendor payment | Allocation inherits bill branch | `purchasing/vendor-payment.ts`: `vendorPaymentAllocations` key on the bill | Snapshot at allocation |
| Inventory reservation | Branch from the source document | `inventory/inventory-reservation.ts`: the header is keyed by `sourceType` and `sourceId`; neither header nor allocations carry a warehouse or location | Derive from the source document |
| Expense, reimbursement | Branch per expense allocation | `hr/hr-expense-claims.ts` and `hr/hr-expense-claim-lines.ts` carry no warehouse or branch column | **Unassigned**: no allocation model exists |
| Payroll | Explicit mapping HR branch to operational branch | No payroll tables | **Not yet supported** |
| Fixed asset | Responsible branch | No asset tables. `hr/hr-asset-handovers.ts` records a handover of something, not an asset register | **Not yet supported** |
| Tax | Branch only where required; external ids separate | `tax/tax-codes.ts` and `tax/tax-config.ts` hold codes, groups, classes and rules; no branch and no external identifier | **Unassigned** pending a tax-regime decision |
| POS sale, shift | Register's immutable branch | `sales/pos-sale.ts`: `posSales` has no register, shift, warehouse or location column | B7 |
| Inventory costing: pools, layers, entries, allocations | Branch through the movement it values | `inventory/inventory-costing.ts`: `inventoryCostPools.scopeWarehouseId` is nullable and null for the organization-wide pool, `inventoryCostLayers.sourceMovementLineId` is required, and `inventoryCostEntries.movementLineId` is nullable, so every costing row hangs off a movement line rather than a branch | Derive from the movement line; costing has no branch of its own |
| GL journal line | Optional dimension from source allocation | `accounting/journal-entries.ts`: `journalEntries` and `journalEntryLines` carry no branch | B5, legacy stays unassigned (BR-10) |
| Reconciliation | Optional dimension; unassigned is allowed | `accounting/reconciliation.ts`: `reconciliationRuns` are append-only audits of a subject, `reconciliationLines.warehouseId` and `locationId` are nullable | Record the dimension when the subject has one; leave it null otherwise |

Coverage: every table in `packages/db/src/schema` that represents a transaction or a document is in this table. The tables left out are reference and configuration data (items, parties, accounts, payment accounts, payment terms, BOMs and assembly cost types, batches, billing, CRM, email, data exchange, HR master data and the activity log), which have no branch source of their own.

## 5. Separation checks (nothing is conflated)

| Pair                                        | Evidence they are separate today                                         | Risk to watch                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| HR branch vs operational branch             | `hr_branches` has no warehouse link and a soft `branch_id` on employees  | B1 must not reuse `hr_branches` or its contracts. Any B5 payroll mapping is a new explicit table. |
| Warehouse vs branch                         | Warehouses are sites that own a location tree                            | A branch is not a warehouse parent (SPEC 3.2). Warehouse tree stays unchanged.                    |
| Payment account vs GL account               | `payment_accounts.account_id` points at an account                       | B7 branch availability is a new field on the payment account, not on the GL account.              |
| Payment account vs branch                   | No link                                                                  | Shared bank accounts must stay possible.                                                          |
| POS register vs branch                      | No register exists                                                       | A register will need its own immutable branch (B7).                                               |
| App Mode, RBAC, entitlement vs branch scope | Mode access lives in `role/role.mode-access.ts`; entitlements in billing | Branch scope is a fourth, independent check.                                                      |

**B0-06, the cash-account facts.** A cash account is a GL asset account marked as a payment account, and the organization may name one default for receipts and one for payments. That is the whole treasury model today: there is no register, no shift, no till, and no per-branch availability anywhere. The POS row above is the other half: a sale is a workflow record that creates the ordinary sales order, delivery, invoice and customer payment and remembers their ids, so the money side of a POS sale is a normal customer payment against a payment account, and the register the policy wants has nothing in the schema to attach to. OD-2 was answered on 2026-12-07 as a nullable single branch plus a branch-availability table for shared accounts, decided at B7, so what B7 inherits is a table with no branch column and no register to hang one on rather than a half-built one.

## 6. Member scope and API enforcement

What exists:

- Membership: `organization_users` (owner, managed, portal) and `organization_user_roles`.
- Permission check: route middleware `role/role.middleware.ts:42-48` calls `checker.check({ userId }, key, { orgId, resourceId })`, where `resourceId` comes from an optional route parameter. Role statements store `resource` and `action` and an optional `resource_id` (`access-control/role.ts:88-110`, default `*`).
- Per-module permission keys follow `<action>:<resource>`, for example `warehouse/warehouse.permissions.ts`.

What does not exist: any member-level data scope, any branch assignment, any query filter by branch, any branch in a request context.

**Gap G2.** `resource_id` identifies one record, for example one role or one document. A branch scope selects many records through a derived attribute. Reusing `resource_id` for branches would need one statement per record. B3 needs its own resolver and storage, as SPEC 4.2 proposes. No existing path secures branch-owned data today, so the list below is the full B3 surface.

Paths B3 must cover, by module directory under `apps/server/src/api/modules`: `warehouse`, `warehouse-location`, `inventory-projection`, `stock-movement`, `inventory-transfer`, `inventory-adjustment`, `inventory-reservation`, `inventory-costing`, `batch`, `assembly-order`, `sales-order`, `sales-delivery`, `sales-invoice`, `sales-credit-note`, `sales-return`, `purchase-order`, `purchase-receipt`, `purchase-return`, `purchase-shipment`, `vendor-bill`, `supplier-credit-note`, `customer-payment`, `vendor-payment`, `payment-account`, `pos-sale`, `accounting` (reports), `dashboard`, `expenses`, `data-exchange` (import and export), `activity` and `activity-log`, and `sync`. For each, B3 tests need list, detail, options, create, update, post, reverse, report and export checks, and aggregate checks (totals, counts, dashboard tiles) that must not include hidden branches. Aggregate and export paths are the likely leaks because they read projections without a per-record guard.

The list is derived from the directory listing of `apps/server/src/api/modules` at the baseline above. Whether each module actually exposes a path in each category was the open part of B0-05; revision 3 closes it at the route level with a per-module category matrix in section 11, which also records what a path inventory cannot see. B3 still confirms per module, by reading handlers, before enforcement.

## 7. Read-only legacy preflight (design)

Purpose: tell an owner, per organization, what branch mapping is safe and what is not. It reads, never writes, and can be run repeatedly. No part of it has been run.

Output per organization (one row each, plus detail on request):

1. Physical warehouses: count, default, active, with address fields shown but never used to infer branch (SPEC 9.4).
2. Virtual and system warehouses: TRANSIT present, other `is_system` rows.
3. Stock position: sum of balances per warehouse, number of batches with balance, open transfers and in-transit quantity (TRANSIT balances).
4. History that locks branch ownership (BR-09): posted movements, cost layers, transfers, posted documents per warehouse.
5. G1 finding: posted documents whose lines use more than one warehouse. Documents considered: sales order, delivery, return; purchase order, receipt, return; assembly order components and outputs against the header.
6. Default warehouse: exactly one default, active, physical (matches `ux_warehouse_org_default` and service rules).
7. Members: owners, managed members with at least one role, portal users, by organization. Used to prove that default scope ALL preserves current access.
8. Payment accounts: count, defaults. POS: registers and shifts do not exist, reported as zero.
9. HR branches present, reported but never mapped automatically (BR-01).

Rules for the report:

- SELECT only, in a transaction with `read only`, with a statement timeout. Output is a file or a table in a separate reporting schema if the owner approves one. No writes to business tables.
- Never print personal data. Counts and ids only.
- Idempotent: same input, same output apart from a timestamp.
- Preflight failure blocks the B2 migration for that organization. It does not block other organizations.

Rollback and access compatibility requirements for the later migration (B2, B3). These are requirements, not implementation:

- MAIN created per organization with `onConflictDoNothing` on `(org_id, code)`. Existing physical warehouses assigned to MAIN in the same transaction. No stock, batch, movement or cost row is touched.
- Default warehouse compatibility: the organization default warehouse stays the default of the default branch (SPEC 3.2).
- Rollback of the branch assignment is a metadata revert: warehouses keep working with `branch_id` ignored. Rollback never deletes branches that have history.
- Member scope backfill gives every existing member `ALL`. Restrictive `SELECTED` is only enabled per organization after the access report and tests pass (SPEC 9.7). Owners always have full access.
- Documents already posted keep their attribution forever (Foundations 4.2). Legacy journal lines stay unassigned.
- Migration numbers come after the latest on `dev` at merge time. `dev` is at `0098_module_overrides` at this baseline. The owner migration gate is closed: no migration, snapshot or journal change is part of B0.

### B0-08: read-only preflight run sheet (revision 3, unrun)

**Status: nothing here has been run.** No database has been named for it — asked on #657 and #1206 (7659972493) — so this is the design above turned into statements a person can run in one sitting, not evidence. Every query is written against columns verified at `dev` `19978474`; the one query deliberately left unwritten is named at the end rather than guessed.

**Safety contract, unchanged from the design above and repeated because these statements are meant to be pasted.** `SELECT` only. Run inside `BEGIN TRANSACTION READ ONLY; SET LOCAL statement_timeout = '60s';`. Counts and ids only — no usernames, no addresses, no document text. Nothing is written to a business table. Output is a file. Re-running produces the same numbers apart from the timestamp.

**Query 1 — physical warehouses.** `warehouses.code`, `name`, `is_default`, `is_system`, `is_active`; address fields are shown, never used to infer a branch.

```sql
select w.code, w.name, w.is_default, w.is_system, w.is_active,
       (w.address_line is not null) as has_address,
       (select count(*) from warehouse_locations l
         where l.warehouse_id = w.id and l.is_active and l.is_stockable) as stockable_locations
from warehouses w
where w.org_id = :org
order by w.is_default desc, w.code;
```

**Query 2 — virtual and system warehouses.** TRANSIT present, and every other `is_system` row.

```sql
select w.code, w.name, w.is_system, w.is_active,
       (select count(*) from inventory_items i where i.warehouse_id = w.id and i.on_hand_qty <> 0) as rows_with_balance
from warehouses w
where w.org_id = :org and w.is_system
order by w.code;
```

**Query 3 — stock position per warehouse.** Balances are location-level (`inventory_items.on_hand_qty`, `reserved_qty`, `in_transit_qty`, all `numeric(18,6)` in the base unit); the roll-up to a warehouse is the only aggregation here.

```sql
select w.code,
       count(distinct i.item_id)                     as items,
       coalesce(sum(i.on_hand_qty), 0)               as on_hand,
       coalesce(sum(i.reserved_qty), 0)              as reserved,
       coalesce(sum(i.in_transit_qty), 0)            as in_transit,
       count(*) filter (where i.on_hand_qty <> 0)    as location_rows_with_balance
from warehouses w
left join inventory_items i on i.warehouse_id = w.id
where w.org_id = :org
group by w.code
order by w.code;
```

**Query 4 — history that locks branch ownership (BR-09).** Posted movements, cost layers and transfers per warehouse. Movement lines carry locations rather than warehouses, so the warehouse comes through `warehouse_locations`.

```sql
select w.code,
       (select count(*) from stock_movement_lines l
          join warehouse_locations wl on wl.id = l.from_location_id
         where wl.warehouse_id = w.id)                                  as movement_lines_out,
       (select count(*) from inventory_cost_layers c
          join inventory_items i on i.id = c.inventory_item_id
         where i.warehouse_id = w.id and c.remaining_qty <> 0)          as open_cost_layers,
       (select count(*) from inventory_transfers t
         where t.org_id = w.org_id
           and (t.source_warehouse_id = w.id or t.destination_warehouse_id = w.id)) as transfers
from warehouses w
where w.org_id = :org
order by w.code;
```

**Query 5 — cost layers that need review.** Values are integer minor units (`money()` is `bigint`), so the sum is money, not a ratio. The B0-07 evidence fixed the zero-cost and legacy-layer defects; this is the read-only count of what a migration would find before touching it.

```sql
select count(*) filter (where c.is_zero_cost)   as zero_cost_layers,
       count(*) filter (where c.needs_review)   as needs_review_layers,
       count(*) filter (where c.cost_source is null) as legacy_layers,
       coalesce(sum(c.remaining_value), 0)      as remaining_value  -- minor units, not a decimal
from inventory_cost_layers c
join inventory_items i on i.id = c.inventory_item_id
where i.org_id = :org and c.remaining_qty <> 0;
```

**Query 6 — default warehouse validity.** Exactly one default, active, physical. `ux_warehouse_org_default` enforces at most one; this shows whether the one that exists is usable.

```sql
select count(*) filter (where is_default and is_active and not is_system) as valid_defaults,
       count(*) filter (where is_default)                                 as defaults,
       count(*) filter (where is_default and (not is_active or is_system)) as unusable_defaults
from warehouses
where org_id = :org;
```

**Query 7 — members by type.** The proof that default scope `ALL` preserves current access: counts only, never usernames.

```sql
select u.type, count(*) as members
from organization_users u
where u.org_id = :org and u.is_active
group by u.type
order by u.type;
```

**Query 8 — payment accounts and POS.** Cash accounts are marked GL accounts with one default receipt and one default payment (section 2); registers and shifts do not exist and are reported as zero rather than queried.

```sql
select p.kind,
       count(*)                                    as accounts,
       count(*) filter (where p.is_default_receipt) as default_receipts,
       count(*) filter (where p.is_default_payment) as default_payments
from payment_accounts p
where p.org_id = :org
group by p.kind
order by p.kind;
```

**Query 9 — HR branches present.** Reported, never mapped automatically (BR-01).

```sql
select b.status, count(*) as branches
from hr_branches b
where b.org_id = :org
group by b.status
order by b.status;
```

**The one query left unwritten, deliberately.** Output 5 of the design — posted documents whose lines use more than one warehouse — spans the sales, purchasing and assembly line tables. Writing it here without reading each of those schemas at this baseline would mean inventing column names in a document whose whole value is that its statements run. It is the next piece of B0-08 work, and it needs the same treatment as the nine above: read the line tables, then write the union.

### B0-08: output 5, the multi-warehouse document query (revision 4, unrun)

**Status: unrun, like the rest of the run sheet.** No database has been named. This is the one statement revision 3 deliberately left out, now written against columns verified at `dev` `cd23509c`.

The design asks for *posted documents whose lines use more than one warehouse*, because those are the documents a per-warehouse branch assignment cannot attribute cleanly — the G1 finding. Every family carries `warehouse_id` on its **lines**, not only on its header, and this reads the line columns rather than the header so a document whose lines were entered against different warehouses is visible even when the header looks single-warehouse.

Columns verified at this baseline: `sales_order_lines.warehouse_id` and `sales_order_lines.sales_order_id`; `sales_delivery_lines.warehouse_id`, `.sales_delivery_id`; `sales_return_lines.warehouse_id` (nullable), `.sales_return_id`; `purchase_order_lines.warehouse_id`, `.purchase_order_id`; `purchase_receipt_lines.warehouse_id`, `.purchase_receipt_id`; `purchase_return_lines.warehouse_id`, `.purchase_return_id`; `assembly_order_components.warehouse_id`, `.assembly_order_id`; `assembly_order_outputs.warehouse_id`, `.assembly_order_id`. Every parent has `org_id` and a `status` column, and the assembly header carries its own `warehouse_id` for comparison.

```sql
with doc_lines as (
  select 'sales_order' as kind, l.sales_order_id as doc_id, o.status::text as status, l.warehouse_id
    from sales_order_lines l join sales_orders o on o.id = l.sales_order_id
   where o.org_id = :org
  union all
  select 'sales_delivery', l.sales_delivery_id, d.status::text, l.warehouse_id
    from sales_delivery_lines l join sales_deliveries d on d.id = l.sales_delivery_id
   where d.org_id = :org
  union all
  select 'sales_return', l.sales_return_id, r.status::text, l.warehouse_id
    from sales_return_lines l join sales_returns r on r.id = l.sales_return_id
   where r.org_id = :org and l.warehouse_id is not null
  union all
  select 'purchase_order', l.purchase_order_id, o.status::text, l.warehouse_id
    from purchase_order_lines l join purchase_orders o on o.id = l.purchase_order_id
   where o.org_id = :org
  union all
  select 'purchase_receipt', l.purchase_receipt_id, r.status::text, l.warehouse_id
    from purchase_receipt_lines l join purchase_receipts r on r.id = l.purchase_receipt_id
   where r.org_id = :org
  union all
  select 'purchase_return', l.purchase_return_id, r.status::text, l.warehouse_id
    from purchase_return_lines l join purchase_returns r on r.id = l.purchase_return_id
   where r.org_id = :org
  union all
  select 'assembly_component', c.assembly_order_id, a.status::text, c.warehouse_id
    from assembly_order_components c join assembly_orders a on a.id = c.assembly_order_id
   where a.org_id = :org
  union all
  select 'assembly_output', x.assembly_order_id, a.status::text, x.warehouse_id
    from assembly_order_outputs x join assembly_orders a on a.id = x.assembly_order_id
   where a.org_id = :org
)
select kind, status, count(*) as documents_with_more_than_one_warehouse
from (
  select kind, doc_id, status, count(distinct warehouse_id) as warehouses
    from doc_lines
   group by kind, doc_id, status
) d
where warehouses > 1
group by kind, status
order by kind, status;
```

**Two readings of the same query**, both worth running: grouped by `kind, status` for the summary above, and the document ids themselves for the ones that need a person to look at them:

```sql
-- same CTE, then:
select kind, status, doc_id, count(distinct warehouse_id) as warehouses
  from doc_lines
 group by kind, status, doc_id
having count(distinct warehouse_id) > 1
 order by kind, warehouses desc, doc_id;
```

**What this query cannot tell you.** It shows where attribution is ambiguous; it does not decide which warehouse a document belongs to. Section 4 already records the authoritative source per document type — for these families it is the line's own warehouse, and a document with lines in two warehouses has two answers. That is the finding, not a defect in the query.

**Not covered here, deliberately.** Documents that are posted through a movement rather than a document line (adjustments, transfers) are already covered by queries 3 and 4, which count movements per warehouse. `sales_invoice_lines` and `sales_credit_note` lines carry no warehouse of their own and take it from the delivery or the order they settle, so they are not separate rows here — adding them would double-count the same ambiguity.

**What a run would produce, and what it would not.** These statements produce the per-organization picture the design asks for. They do not decide anything: a preflight failure blocks the B2 migration for that organization (section 7) and nothing else, and no output from this sheet is a branch assignment.

## 8. B1 handoff facts (for #658, #661, #665)

These are findings, not decisions. Names are proposals until B0 is accepted.

- Existing seed path for MAIN: add to `seedOrganizationDefaults` beside `seedInventoryDefaults` (`organization.service.ts:44-46`), same transaction, same idempotency style.
- Closure-factory module pattern to follow: `apps/server/src/api/modules/warehouse` (`warehouse.service.ts`, `.repository.ts`, `.permissions.ts`, `.error-map.ts`, `hono-routes`).
- Contracts location pattern: `packages/contracts/src/<module>` with `locales/{en,ar}.json` and no database or runtime imports (root `AGENTS.md`).
- HR separation: B1 and B6 must not import or extend `hr_branches`. No code path today reuses it for operations.
- Branch id in a session or context payload does not exist today. B6 should fetch the branch list (options) and not assume a session field.
- Screens: B1 ships contracts, schema, services and routes only. Settings screens belong to B6 per the implementation plan. This answers the question Bot-011 raised on #658 and needs Bot-001 or the owner to confirm.

## 9. Owner decisions

**Answered on 2026-12-07.** OD-1 to OD-6 are recorded at #657 comment 7474676831 and OD-7 to OD-9 at #658 comment 7474677398. The answers are in those two comments and are not restated here, so this file cannot drift from them. What follows records that they are settled and keeps the recommendation column as history only; nothing in this section is an open question.

Two consequences of the answers that the later phases inherit: MAIN is seeded for existing organizations in B2, not B1, and the branch type list is the closed enum the owner fixed rather than an open field. Warehouse list endpoints carry a `branchId` filter for B2 and B4, which is the first place a member can narrow a list by branch.

| ID   | Decision                                                                  | Recommendation                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OD-1 | How to enforce "one branch per document" given line-level warehouses (G1) | Validate every line warehouse against the document branch at B2/B5. Preflight blocks mapping a warehouse pair that appears together on a posted document. Never split posted documents. |
| OD-2 | Where branch availability lives for payment accounts                      | Nullable single branch plus a branch-availability table for shared accounts, decided at B7. Not needed for B1.                                                                          |
| OD-3 | Expense and payroll branch allocation                                     | Defer until a general expense allocation model exists. HR claims stay unassigned.                                                                                                       |
| OD-4 | Tax branch and external registration mapping                              | Defer to B5 tax slice. Keep external identifiers in a separate mapping.                                                                                                                 |
| OD-5 | Default member scope for existing managed members at migration            | `ALL`, as SPEC 9.7 says. Confirm before B3.                                                                                                                                             |
| OD-6 | Journal line `branch_id` as optional dimension                            | Nullable, new postings only (BR-10). Confirm at B5.                                                                                                                                     |

## 10. Acceptance criteria mapping (#657)

| Criterion                                                                                     | Where                         | State                    |
| --------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------ |
| Every domain has a source rule or an unassigned/not-yet-supported status                      | Section 4                     | Complete for every document table on `dev`; owner review is part of the packet |
| One-branch compatibility and organization/legal-entity assumptions recorded                   | Section 1, 7, Foundations 2.1 | Drafted                  |
| HR branch, operational branch, warehouse, branch, payment account, POS register not conflated | Section 5                     | Drafted                  |
| Existing schema and code evidence cited by path, unresolved assumptions as owner decisions    | Sections 2, 3, 9              | Drafted                  |
| Read-only migration report and rollback/preflight requirements defined, no data mutated       | Section 7                     | Designed, not run        |

Not verified in this audit: the contents of any real organization's data, and any behaviour that needs a database. The handler-level audit (B0-05) and the transfer-costing evidence (B0-07) are recorded in sections 6 and 12. The real-database transfer test B0-07 was waiting on is merged on `dev` (`ce942354`); the one item still open in section 12 is F7, a spec question about whether a WAC transfer should write per-location TRANSIT layers.

## 11. Route inventory for B3 (B0-05, route level)

Method: for each module under `apps/server/src/api/modules`, the route files in `hono-routes/` were listed and counted by HTTP method declaration at baseline `8d3159c6`. This is an inventory of what exists, not an audit of what each handler does. The "Branch-sensitive paths" column is a reading of route names against the data each reads, and every row still needs a per-handler check in B3 before enforcement.

| Module                                                                                                  | Route files / methods                                                                      | Branch-sensitive paths by name                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| warehouse                                                                                               | 9 routes (create, update, deactivate, reactivate, set-default, delete, get, list, options) | Create and set-default need branch validation; options and list need member scope                                                                                                    |
| warehouse-location                                                                                      | 16 routes (tree, lookup, bulk-create, move, block, barcode)                                | Lookup by barcode and options reveal warehouse contents                                                                                                                              |
| stock-movement                                                                                          | 3 (item stock, balances, movements)                                                        | Balances and item stock are projections                                                                                                                                              |
| inventory-projection, inventory-reservation, activity-log                                               | No route files                                                                             | Read through other modules; check their callers                                                                                                                                      |
| inventory-transfer                                                                                      | 9 routes in `index.ts`                                                                     | Source and destination branch checks; dispatch, receive, return, reverse                                                                                                             |
| inventory-adjustment                                                                                    | 10 (confirm, cancel, stock snapshot, options)                                              | `get-stock-snapshot` is a projection read                                                                                                                                            |
| inventory-costing                                                                                       | 2 plus `reports/`                                                                          | Valuation reports aggregate across warehouses                                                                                                                                        |
| batch                                                                                                   | 2 (create, list)                                                                           | Batch master is org-wide by decision (BR-04); quantity views must not leak hidden branches                                                                                           |
| assembly-order                                                                                          | 1 file, routes in `index.ts`                                                               | Components and outputs carry their own warehouse (section 3)                                                                                                                         |
| sales-order, sales-delivery, sales-return, sales-credit-note, sales-invoice                             | 9, 7, 8, 7, 13                                                                             | Post, reverse, `ar-aging`, `ar-reconciliation`, `customer-statement`, `sales-receipt`, `list-invoiceable-lines` are reports or cross-document reads                                  |
| purchase-order, purchase-receipt, purchase-return, purchase-shipment, vendor-bill, supplier-credit-note | 9, 7, 1, 7, 11, 1                                                                          | `ap-aging`, `ap-reconciliation`, `supplier-statement`                                                                                                                                |
| customer-payment, vendor-payment                                                                        | 7 each                                                                                     | Allocation and post paths                                                                                                                                                            |
| payment-account                                                                                         | 4                                                                                          | Branch availability not present (OD-2)                                                                                                                                               |
| pos-sale                                                                                                | 3 (create, read)                                                                           | No branch or register context yet                                                                                                                                                    |
| accounting                                                                                              | 22                                                                                         | `general-ledger`, `trial-balance`, `profit-and-loss`, `balance-sheet`, journal list and post: aggregate paths. Branch reports are not defined until B5                               |
| dashboard                                                                                               | 2 (layout, widget)                                                                         | Widgets aggregate; a hidden-branch total would leak here                                                                                                                             |
| expenses                                                                                                | 34                                                                                         | HR claims, advances, loans. No branch. Unassigned (OD-3)                                                                                                                             |
| data-exchange                                                                                           | 36                                                                                         | Export, import, `get-stock-on-hand`, `get-stock-reconciliation`, `get-trial-balance-report`: export and report paths read across the organization                                    |
| activity                                                                                                | 9                                                                                          | `follow-ups-report`                                                                                                                                                                  |
| sync                                                                                                    | 13                                                                                         | `get-bootstrap`, `pull`, `post-mutations`: offline replication copies data to devices and accepts writes. Member scope must reach the sync read and write path, not only REST routes |

**Gap G3.** Offline sync (`sync/pull`, `get-bootstrap`, `post-mutations`) is a second read and write channel for branch-owned data, and it is org-scoped only: the handlers guard on `pull:sync` or `push:sync` plus the organization id, the change-log read takes `orgId` alone, and the PowerSync streams filter on `org_id` alone. A REST-only scope check would leave it open, and the exposure is the whole organization rather than a slice of it. B3 must either apply the same resolver there or exclude branch-owned tables from restricted-scope sync. This is new information not in SPEC 4.3.

### B0-05: handler-level audit (revision 2)

The route inventory above is the map. This is what the handlers do with it, read at `dev` `430d0e80`. Method: code reads, plus one unit run. No database was available, so nothing here is integration evidence.

- **Enforcement is split, and there is no single choke point.** Some modules check at the route with `requirePermission(...)`: `accounting` 22 of 22 routes, `stock-movement` 3 of 3, `inventory-transfer/hono-routes/index.ts`, `inventory-adjustment`, `sales-order`, `sales-delivery`, `sales-invoice`, `purchase-order`, `purchase-receipt`, `purchase-shipment`, `vendor-bill`, `customer-payment`, `vendor-payment`, `batch`. Others check inside the service with `can(actorId, P, orgId)`: `warehouse` 9 of 9 methods (`warehouse.service.ts:136,161`), `warehouse-location` 16 of 17, `inventory-transfer` service 13 of 13, `purchase-return`, `supplier-credit-note`, `expenses`, `activity`, `sync` 13 of 13. `data-exchange` uses `deps.permissions.check({userId}, key, {orgId, resourceId})` with the key chosen per entity. `dashboard` uses a per-widget checker with an access list.
- **Consequence for B3.** A resolver installed only as middleware misses every service-guarded module; a resolver installed only in services misses the middleware modules. The branch predicate belongs where the query is built, and the placement has to be decided per module by reading the handler. A clean pattern scan is not evidence that a module is unguarded: a scan run for this audit reported three modules as unguarded, and all three were guarded by idioms it did not know.
- **Internal writers with no actor check, by design.** `stock-movement/stock-movement.service.ts:437-438` (`post`, `reverse`) and `batch/batch.service.ts:43-44` are documented INTERNAL: the calling module authorized its own operation. Safe only while no route exposes them. Checked: `stock-movement/hono-routes` holds three routes, all reads, each with `requirePermission("read:stock-movement")`, and none reaches those writers. That is the property B3 must not break.
- **The offline-sync channel, in detail.** `sync/sync.service.ts:910` (`pull`) and `:1037` (`bootstrap`) guard on `pull:sync` plus `orgId` and then read the whole organization change log; `postMutations` (`:783`) guards on `push:sync` plus `orgId` and stages captures, with promotion delegating to the domain service (`sync/deps.ts:97-99`) so domain permissions apply at promotion. The PowerSync streams (`sync/sync.powersync.ts`) filter on `org_id = auth.parameter('org_id')` only, and `sync_stock` streams `stock_movements` and `stock_movement_lines` for the whole organization. A member restricted to one branch would receive every branch's stock, orders and documents through all three.
- **Nothing to filter on yet.** No branch column exists on any branch-owned table: `warehouses` has none, stock lines carry `from_location_id` and `to_location_id`, and the WAC pool is org-wide. B2's `warehouses.branch_id` is a prerequisite for B3 enforcement, not a parallel task.

### B0-05: route-category coverage (revision 3)

The section above counts route files per module. This closes the question section 6 left open — *whether each module actually exposes a path in each category* — by reading every route declaration rather than the file names.

**Method.** Every `.ts` file under `apps/server/src/api/modules` was scanned for `createRoute(...)`, excluding `*.test.ts`, `*.spec.ts` and `__tests__`. There are two declaration forms and both are read:

- an object literal with `method:` and `path:` keys, where `path` is a string, a template with `${base}`, or a bare identifier resolved from a `const base = "..."` in the same file;
- a positional helper, `...base("read:assembly-order", "get", "/organizations/{orgId}/assembly-orders", ...)`, where the method and path are the second and third arguments. Five modules declare every route this way — `assembly-order`, `bill-of-materials`, `purchase-return`, `supplier-credit-note`, `assembly-cost-type` — and a scanner that reads only `method:`/`path:` keys silently omits all 48 of their routes. That was this document's own first error, recorded here so the next reader running the same scan knows the blind spot.

A route whose path contains both `/reports/` and `export` (`/hr/reports/export/{reportKey}`) is counted in both the report and export columns, which is why the columns sum to 757 across 756 distinct declarations. Baseline: `dev` `df002263`. Result: **756 distinct method+path declarations in 68 modules** — 189 list, 85 detail, 22 options, 178 create, 87 update, 73 delete, 73 posting/state actions, 14 reverse, 27 report, 9 export, 0 aggregate.

Categories are assigned by declaration, not by behaviour: `options` is a path whose last segment contains `option`; `export` a path containing `export`; `report` a path containing `/reports/`; `reverse` a path ending `/reverse`; a posting/state action is a `POST` whose last segment is a verb (`post`, `confirm`, `complete`, `close`, `deactivate`, `set-default`, `assign` and so on); `create` is a `POST` on a collection; `update` a `PUT`/`PATCH` on one record or singleton; `detail` a `GET` ending in a parameter; `list` any other `GET`.

| Module | list | detail | options | create | update | delete | post | reverse | report | export | aggregate | total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `accounting` | 4 | 2 | - | 4 | 3 | 2 | 2 | 1 | 4 | - | - | 22 |
| `activity` | 1 | 1 | 1 | 1 | 1 | 1 | 2 | - | 1 | - | - | 9 |
| `admin` | 3 | 1 | - | 2 | - | - | 1 | - | - | - | - | 7 |
| `assembly-cost-type` | 1 | 1 | - | 1 | 1 | 1 | - | - | - | - | - | 5 |
| `assembly-order` | 4 | 1 | - | 2 | 1 | 1 | 2 | 1 | 3 | - | - | 15 |
| `attendance` | 7 | 7 | 2 | 9 | 5 | 5 | - | - | - | - | - | 35 |
| `auth` | 1 | - | - | 7 | 1 | 1 | 1 | - | - | - | - | 11 |
| `batch` | 1 | - | - | 1 | - | - | - | - | - | - | - | 2 |
| `bill-of-materials` | 5 | 1 | - | 1 | 1 | 1 | 3 | - | - | - | - | 12 |
| `billing` | 2 | 1 | - | 4 | - | - | 1 | - | - | - | - | 8 |
| `business-applications` | - | 1 | - | - | - | - | - | - | - | - | - | 1 |
| `campaign` | 2 | 1 | - | 2 | 1 | 2 | 3 | - | 1 | - | - | 12 |
| `customer-payment` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `dashboard` | 1 | 1 | - | - | - | - | - | - | - | - | - | 2 |
| `data-exchange` | 10 | 1 | - | 9 | 2 | 1 | 3 | - | 2 | 8 | - | 36 |
| `employee` | 1 | 1 | 1 | 2 | 1 | 1 | - | - | - | - | - | 7 |
| `expenses` | 6 | 4 | 1 | 15 | 4 | 1 | 6 | - | - | - | - | 37 |
| `geo` | 5 | 1 | - | - | - | - | - | - | - | - | - | 6 |
| `inventory-adjustment` | 3 | 1 | 1 | 1 | 1 | 1 | 2 | - | - | - | - | 10 |
| `inventory-costing` | 5 | - | - | 1 | - | - | - | - | - | - | - | 6 |
| `inventory-transfer` | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | - | - | - | 9 |
| `item` | 3 | 1 | 2 | 2 | 1 | 1 | 1 | - | - | - | - | 11 |
| `item-category` | 2 | 1 | 1 | 1 | 1 | 1 | - | - | - | - | - | 7 |
| `lead` | 1 | 1 | 1 | 3 | 1 | 1 | 2 | - | 1 | - | - | 11 |
| `leave` | 5 | 3 | - | 7 | 3 | 2 | 2 | - | - | - | - | 22 |
| `navigation` | 1 | - | - | - | - | - | - | - | - | - | - | 1 |
| `onboarding` | 8 | 7 | - | 8 | 4 | 5 | 6 | - | - | - | - | 38 |
| `opportunity` | 2 | 1 | 1 | 4 | 1 | - | 1 | - | 1 | - | - | 11 |
| `org-structure` | 5 | 4 | 4 | 4 | 4 | 4 | - | - | - | - | - | 25 |
| `organization` | 1 | 1 | - | 1 | 1 | - | - | - | - | - | - | 4 |
| `organization-feature` | 1 | - | - | - | 1 | - | - | - | - | - | - | 2 |
| `organization-invitation` | 2 | - | - | 7 | - | - | - | - | - | - | - | 9 |
| `organization-module` | 1 | - | - | - | 1 | - | - | - | - | - | - | 2 |
| `organization-user` | 4 | - | - | 5 | 3 | - | 1 | - | - | - | - | 13 |
| `otp` | - | - | - | 1 | - | - | - | - | - | - | - | 1 |
| `party` | 1 | 1 | 1 | 2 | 1 | 1 | - | - | - | - | - | 7 |
| `payment-account` | 1 | - | - | 1 | 1 | 1 | - | - | - | - | - | 4 |
| `payment-term` | 1 | - | - | 1 | 1 | - | - | - | - | - | - | 3 |
| `performance` | 7 | 5 | - | 5 | 5 | 5 | 2 | - | - | - | - | 29 |
| `pos-sale` | 2 | - | - | 1 | - | - | - | - | - | - | - | 3 |
| `purchase-order` | 2 | 1 | - | 1 | 1 | 1 | 3 | - | - | - | - | 9 |
| `purchase-receipt` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `purchase-return` | 2 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 8 |
| `purchase-shipment` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `recruitment` | 7 | 5 | - | 12 | 4 | 5 | 3 | - | - | - | - | 36 |
| `reports` | - | - | - | - | - | - | - | - | 10 | 1 | - | 10 |
| `role` | 5 | 1 | 1 | 1 | 2 | 1 | - | - | - | - | - | 11 |
| `sales-credit-note` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `sales-delivery` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `sales-invoice` | 5 | 1 | - | 3 | 1 | 1 | 1 | 1 | - | - | - | 13 |
| `sales-order` | 2 | 1 | - | 1 | 1 | 1 | 3 | - | - | - | - | 9 |
| `sales-return` | 2 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 8 |
| `self-service` | 6 | 1 | - | 5 | - | - | - | - | - | - | - | 12 |
| `sidebar` | 1 | - | - | - | - | - | - | - | - | - | - | 1 |
| `stock-movement` | 3 | - | - | - | - | - | - | - | - | - | - | 3 |
| `supplier-credit-note` | 2 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 8 |
| `sync` | 5 | 1 | - | 6 | - | - | 1 | - | - | - | - | 13 |
| `tax` | 7 | 3 | - | 7 | 6 | 5 | 4 | - | 4 | - | - | 36 |
| `training` | 8 | 4 | - | 5 | 4 | 4 | - | - | - | - | - | 25 |
| `unit` | 1 | 1 | 1 | 1 | 1 | 1 | - | - | - | - | - | 6 |
| `unit-collection` | 1 | 1 | 1 | 1 | 1 | 1 | - | - | - | - | - | 6 |
| `unit-conversion` | 2 | 1 | - | 1 | 1 | 1 | - | - | - | - | - | 6 |
| `users` | 1 | - | - | - | 1 | - | - | - | - | - | - | 2 |
| `vendor-bill` | 4 | 1 | - | 2 | 1 | 1 | 1 | 1 | - | - | - | 11 |
| `vendor-payment` | 1 | 1 | - | 1 | 1 | 1 | 1 | 1 | - | - | - | 7 |
| `warehouse` | 1 | 1 | 1 | 1 | 1 | 1 | 3 | - | - | - | - | 9 |
| `warehouse-location` | 4 | 1 | 1 | 6 | 1 | 1 | 2 | - | - | - | - | 16 |
| `workspace` | 1 | - | - | - | - | - | - | - | - | - | - | 1 |
| **all** | 189 | 85 | 22 | 178 | 87 | 73 | 73 | 14 | 27 | 9 | 0 | 756 |

**What this changes for B3.**

- **Export is nine paths in two modules**, not one module. `data-exchange` holds eight, all job-scoped: `POST /data-exchange/exports`, `POST /data-exchange/packages/export`, `GET /data-exchange/exports/{jobId}/download`, plus the sync and advance/cancel controls around them. `reports` holds the ninth: `GET /hr/reports/export/{reportKey}`. An export check that only looks at `data-exchange` misses the HR one.
- **Report paths are 27 across nine modules**: `accounting` (4), `reports` (10, HR), `tax` (4), `assembly-order` (3), `data-exchange` (2), `activity`, `campaign`, `lead`, `opportunity`. These are the cross-organization reads that must not include a hidden branch. `assembly-order`'s three — `orders-summary`, `component-usage`, `absorption` — are the shape this warning is about: an assembly report over the whole organization, in a module nobody would have listed from the module directory alone.
- **Aggregates cannot be found by path at all.** No path is named like an aggregate; the earlier draft of this section reported one, which was a false positive from matching `counts` inside `accounts`. The aggregates that matter — dashboard widget payloads, list totals, projection reads such as `inventory-adjustment`'s stock snapshot and `stock-movement` balances — sit inside handlers whose paths look ordinary. B3 has to read those handlers; this table cannot hand it a list.
- **`options` is absent in 51 of 68 modules**, including every module a branch picker would need: `sales-order`, `purchase-order`, `stock-movement`, `pos-sale`, `payment-account`. B6's branch picker cannot assume an options path exists anywhere it needs one; either B3 adds them or the picker reads the branch list module's own options.

**What this method does not see, stated so the table is not read as exhaustive.**

- **A declaration inside a helper is one row for several endpoints.** `inventory-transfer` declares its dispatch, receive, return and reverse family through one `action()` helper invoked four times, so its nine declarations serve twelve endpoints. Section 11's file-level count of 9 and this table's 9 agree with each other and both undercount the endpoints.
- **Module-internal routers mounted by another module** are counted under their own directory, not under the mounting module.
- **A declaration is not proof the path answers.** Reachability, permissions and handler behaviour are the handler-level audit above; the two are meant to be read together.

**Reproduce.** `rg -l '\.\.\.base\(' apps/server/src/api/modules` returns the five positional-helper modules; `rg -c 'createRoute\(' apps/server/src/api/modules` gives 756 literal occurrences in 656 files, which is what the extraction above returns after resolving identifiers and templates. A later reader should re-run it rather than trust the totals if the baseline has moved.

## 12. FIFO, WAC and transfer reconciliation (B0-07)

Policy reference: `docs/modules/inventory-costing/SPEC.md` R33 (WAC transfer is an internal move, pool unchanged), R34 (uncosted FIFO fails), AC7 (transfers through transit leave the pool unchanged, FIFO transfers keep their layers), and SPEC 3.6 of this module (WAC stays organization-wide).

**Revision 3 (2026-12-11).** Revision 2 called the database-level transfer test a draft. It is merged on `dev`, and the two defects it exposed are fixed. The merged changes, all contained in `dev` `b004aa71`:

| PR | Merge commit on `dev` | What it changed |
| --- | --- | --- |
| #1278 | `ce942354` | the real-database transfer-costing test `apps/server/src/api/modules/inventory-transfer/inventory-transfer.costing.int.test.ts`, plus its one line in `apps/server/int-shard-plan.json` |
| #1300 | `7dc836ab` | one owner for transfer costing: the transfer service stopped costing the movement lines the stock engine already costs, which is what made every FIFO transfer dispatch fail on a duplicate allocation key |
| #1302 | `d84d9586` | the FIFO loss path: a transfer closed short now writes the lost value off the transit layers through `TransferLossCostPort.writeOff` |
| #1308 | `d79ee65b` | proof that a loss the transit layers cannot cover aborts the close-short and rolls back the writes it already made |

| Rule                                                                           | Code today                                                                                                                              | Test evidence on `dev` `b004aa71`                                                                                                                                                                          | Result                                          |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| WAC pool is one per item per organization                                      | `inventory/inventory-costing.ts:187` (`scope_warehouse_id` null)                                                                        | `inventory-costing.wac.int.test.ts` covers the worked average, negative stock block and value-in without cost; the merged transfer test adds "AC7: a transfer leaves the weighted-average pool untouched" | Consistent, now at database level               |
| FIFO transfer keeps layer age and origin, takes oldest first, last split exact | `inventory-costing/valuation-engine.ts`                                                                                                 | `inventory-costing.transfer.spec.ts` "transfer costing": oldest layers first, derived layer keeps age and origin, uncovered quantity reported, allocations restored                                        | Consistent, unit level with fakes               |
| Costing has one owner: the stock movement engine costs the transfer lines      | `stock-movement/stock-movement.service.ts` step 6b; `inventory-transfer/inventory-transfer.service.ts` no longer calls dispatch, settle, undoSettle or undoDispatch. Its only remaining direct costing call is the loss write-off (`deps.lossCost.writeOff`) | `inventory-transfer.service.spec.ts` "leaves costing to the stock movement engine"; the dispatch and receive cases below run the real path                                                     | Consistent, and the double cost is gone         |
| AC7: WAC pool unchanged by a transfer                                          | engine no-ops for WAC items per SPEC R33                                                                                                | case "AC7: a transfer leaves the weighted-average pool untouched" reads the pool before and after                                                                                                          | Covered (G4 closed)                             |
| R34: uncosted FIFO transfer fails                                              | engine returns `uncoveredQty`; the adapter that used to keep only `taken` was deleted in #1300, so nothing drops it at the transfer boundary | case "R34: an uncosted FIFO dispatch fails instead of moving stock silently"                                                                                                                             | Covered. The revision 2 reading of G5 was wrong |
| TRANSIT valuation holds value for FIFO                                         | `warehouse.defaults.ts` marks TRANSIT stockable                                                                                         | cases "FIFO: dispatch depletes the source layers and creates transit layers of equal value" and "FIFO: receive moves the transit value to the destination layers"                                          | Covered (G4 closed)                             |
| A loss in transit is costed, and an uncoverable loss aborts                    | `closeShort` calls `TransferLossCostPort.writeOff`; the WAC path leaves the loss to the engine and writes nothing off itself             | cases "FIFO: closing a transfer short writes the lost value off the transit layer", "WAC: closing a transfer short lets the engine cost the loss and writes nothing off itself", "FIFO: a loss the transit layers cannot cover aborts the close-short and rolls every write back" | Covered. The temporary loss gap is closed       |
| A pool-valued item carries value into TRANSIT                                  | the valuation engine's `move` returns early for a weighted-average item (R33), so no transit layer is written for a WAC transfer        | case "F7: a pool-valued item carries value into TRANSIT" is `it.fails`                                                                                                                                     | **Open question, not a proven defect**          |

**Findings carried from the issue thread, corrected against `dev` `b004aa71`.** These are the issue's finding identifiers, kept so the thread and this file agree.

- **F6 is stale.** Revision 2 recorded that an uncosted FIFO dispatch raises nothing. The R34 case is a plain green `it`: the dispatch refuses stock it has no cost for.
**F7 is answered, and the answer is that the case asserts something the spec forbids.** Reading, not a code change:

- **What the code does.** `apps/server/src/api/modules/inventory-costing/valuation-engine.ts:319-324` — `move` returns before touching anything when `input.method === "WAC"`: `return { ok: true, movedQuantity: input.quantity, totalValueMinor: 0n }`. No layer is created, no allocation is recorded, no value moves. The comment on that line cites R33 by name.
- **What the spec says.** `docs/modules/inventory-costing/SPEC.md:154` (R33): *"Transfer (WAC, global pool): internal move, no entries, pool unchanged. The transfer module calls the engine, which no-ops for WAC items and keeps the FIFO derive logic for FIFO items."* And `:380` (AC7): *"Transfers between locations and through transit leave the pool unchanged, FIFO transfers keep their layers."*
- **What the case expects.** `apps/server/src/api/modules/inventory-transfer/inventory-transfer.costing.int.test.ts:319-328` dispatches four units of a `weighted_average` item and asserts a TRANSIT layer carrying `4000`. That is the behaviour R33 and AC7 rule out for a pool-valued item.

**So F7 is not an open question and not a defect: it is a test that encodes the opposite of the spec.** The pool is organization-wide and covers every location; writing a per-location TRANSIT layer for a WAC transfer would count the same value twice, once in the pool and once in transit.

**The trap this leaves, which is worth naming.** The case is `it.fails`, so it passes today by failing. If someone later "fixed" the engine to create that transit layer, the case would start passing — and the suite would call a double-count a success while R33 broke. An `it.fails` that asserts spec-forbidden behaviour is not a placeholder for a decision; it is a direction pointer the wrong way.

**What should happen next, and why I am not doing it here.** The case should be inverted into a positive assertion: a WAC dispatch creates **no** transit layer, and the pool's total value is unchanged by the transfer. That is a two-line change to the same file, and it needs a real transaction to prove (`it.skipIf(!realTx)`), which means CI and not my machine — so it belongs in the costing lane with the evidence that can run it. It is written here as the recommendation, with the paths, rather than shipped unrun.

- **F8 is fixed** in `7dc836ab` (#1300): the transfer no longer costs what the stock engine costs, so a FIFO dispatch and a FIFO receive both complete.
- **The temporary loss gap is fixed** in `d84d9586` (#1302), and its abort path proved in `d79ee65b` (#1308). #1300 removed the transfer's loss settle, which left a from-only FIFO adjustment uncosted with an open transit layer; #1302 writes that value off, #1308 proves the uncovered case rolls back.

**What the file contains on `dev`.** `inventory-transfer.costing.int.test.ts` has eight cases: seven plain `it.skipIf(!realTx)` and one `it.fails` (F7). They need a real transaction, so they run only where `LOCAL_NEON_WS_PORT` is set, which CI does; they are evidenced in CI or not at all. Green evidence for this revision: each head that merged was green on every code check, the only red being the review gate (`786a4855`, `a7e25256`, `c9a0c627`, `fc68561e`, 19 check-runs each), and `dev` at `b004aa71` has 12 check-runs and 0 failures. The eight-case file was not re-run outside CI for this revision. Unit-level helper coverage is unchanged: `inventory-costing.transfer.spec.ts` runs 6 tests with no database.

Branch reports in B4 depend on AC7 holding, so the database evidence was a precondition for B4 acceptance. It now exists and is merged. It does not block B1.

No spec or code was changed by this documentation pass. No database was written.

## 13. Gap and decision register

| ID  | Gap | First phase that must act | Status at revision 3 (2026-12-11) |
| --- | --- | --- | --- |
| G1  | One-branch-per-document versus line-level warehouses (OD-1) | B2 | Open |
| G2  | No branch-capable member scope; `resource_id` is per record | B3 | Open |
| G3  | Offline sync is a second channel scoped to the organization only | B3 | Open |
| G4  | No database-level test of transfer costing for WAC pool and TRANSIT | B4 precondition | **Closed.** Merged in `ce942354` (#1278); the WAC, TRANSIT dispatch and TRANSIT receive cases are green |
| G5  | The transfer adapter drops `uncoveredQty`, so an uncosted dispatch raises nothing | B4 | **Closed, and the reading was wrong.** The adapter was deleted in `7dc836ab` (#1300) and the R34 case asserts the dispatch fails |
| G6  | A pool-valued item carries no value into TRANSIT; the transfer path never calls the WAC strategy | B4 | **Open as a spec question (F7).** Under R33 the pool is organization-wide, so per-location TRANSIT layers may not be expected. Reconcile with the spec before treating it as a code gap |
| G7  | No branch column on any branch-owned table, so B3 has nothing to filter on | B2 prerequisite | Open |

