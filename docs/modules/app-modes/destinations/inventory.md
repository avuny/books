# App Modes P0 — destinations: inventory, costing, BOM and assembly

Area owner: Bot-003 (issue #618). Columns follow IMPLEMENTATION-PLAN §4; requirement sources are
SPEC §§2.5, 6 and 7. Those docs live on branch `docs/app-modes-workspaces` (PR #617) because they are
not on `dev` yet; every route, permission and entitlement fact below was read from code on `dev` at
commit `60295129`.

This file covers the whole `inventory` sidebar heading plus the inventory-family resources that have
no sidebar entry today. It is the only file Bot-003 writes; Bot-002 merges it into `DESTINATIONS.md`.

## How each column was verified

| Column | Source read |
| --- | --- |
| Business resource (ModuleKey) | `packages/contracts/src/modules/registry.ts` entry key |
| Product suite | `product` field of the same registry entry, cross-checked against `packages/contracts/src/modules/product-modules.ts` |
| Current route | `apps/web/src/routes/organization/$orgId/**` file tree; no route taken from a sidebar label |
| Navigation permission | `SIDEBAR_TREE` in `packages/contracts/src/sidebar/constants.ts` (derived from the registry's `permissionKeys` = every grantable action of the module), plus the client-side check inside each web feature module |
| Entitlement | `module.<ProductModuleKey>` keys in `packages/entitlements` (`plan-keys.ts`, `plan-diff.ts`) and whether any gate exists in the server module |
| Web status | route file + feature module tree; "shipped" only where list, create/update and detail all exist |
| Mobile status | `apps/mobile/src/app/**` and `apps/mobile/src/features/**` |
| API enforcement | permission string literals in `apps/server/src/api/modules/<module>/hono-routes/*.ts` (or the module's `*.permissions.ts`) and the entitlement imports in its `deps.ts` |
| Offline behavior | `SYNC_ENTITIES` / `SYNC_WRITABLE_ENTITIES` in `packages/contracts/src/sync/constants.ts` and `offlineTables` in `packages/sync/src/schema.ts` |

Proposed destination IDs are Bot-003 suggestions for P1 (#619); Bot-002 owns the final registry.

## Matrix

Suite column is `MODULES[resource].product`. "Nav permission" is what makes the sidebar option render
today, not a route guard (see F-3). "Entitlement" is the snapshot key that should gate the
destination; its enforcement status is in the findings, not the cell.

| Destination ID | Mode | Business resource | Suite | Current route | Nav permission | Entitlement | Web status | Mobile status | API enforcement | Offline behavior | Owner |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `inventory.items` | inventory | `item` | `inventory` | `/organization/$orgId/items`, `/items/$itemId` | sidebar `item`: any of `read/create/update/delete:item`; no client check | `module.inventory` | shipped | partial (list + detail routes exist, both scaffold views) | `read/create/update/delete:item` | offline read (in `SYNC_ENTITIES` + `offlineTables`; screen not wired yet) | `apps/server/src/api/modules/item/SPEC.md` |
| `inventory.item-categories` | inventory | `item_category` | `inventory` | `/organization/$orgId/item-categories`, `/$categoryId` | sidebar `itemCategory`: any of `read/create/update/delete:item-category`; client `useResourceAbilities(orgId, "item-category")` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete:item-category` | offline read (`offlineTables` has `item_categories`; no mobile screen) | `apps/server/src/api/modules/item-category/SPEC.md` |
| `inventory.units` | inventory | `unit` | `inventory` | `/organization/$orgId/units`, `/units/$unitId` | sidebar `unit`: any of `read/create/update/delete:unit`; client `useResourceAbilities(orgId, "unit")` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete:unit` | offline read (`offlineTables` has `units`; no mobile screen) | `apps/server/src/api/modules/unit/SPEC.md` |
| `inventory.unit-collections` | inventory | `unit_collection` | `inventory` | `/organization/$orgId/unit-collections`, `/$collectionId` | sidebar `unitCollection`: any of `read/create/update/delete:unit` (the collection reuses the `unit` permission keys); client `useResourceAbilities(orgId, "unit")` | `module.inventory` | shipped | absent | `read/create/update/delete:unit` (same keys as units) | offline read (`offlineTables` has `unit_collections`; no mobile screen) | `apps/server/src/api/modules/unit-collection/SPEC.md` |
| `inventory.warehouses` | inventory | `warehouse` | `inventory` | `/organization/$orgId/warehouses` (list + dialog create/edit + details sheet); legacy `/warehouse` redirects here | sidebar `warehouse`: any of `read/create/update/delete/deactivate:warehouse`; client `useGetMyPermissions` + `hasPermission` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete/deactivate:warehouse` (`warehouse.permissions.ts`) | offline read (`offlineTables` has `warehouses`, `warehouse_locations`; no mobile screen) | `apps/server/src/api/modules/warehouse/SPEC.md` |
| `inventory.warehouse-locations` | inventory | `warehouse_location` | `inventory` | no route of its own; locations are managed inside the warehouse details sheet and picked in forms | no sidebar entry; registry has no `sidebar` block | `module.inventory` | partial (embedded only) | absent | `read/create/update/delete/move/block/change_barcode:warehouse-location` | offline read (`offlineTables` has `warehouse_locations`; no mobile screen) | `apps/server/src/api/modules/warehouse-location/SPEC.md` |
| `inventory.stock-movements` | inventory | `stock_movement` | `inventory` | `/organization/$orgId/stock-movements` | sidebar `stockMovement`: any of `read/create/update/delete:stock-movement`; page has no client permission check | `module.inventory` | shipped (read-only ledger: list, filters, column set, mobile card; no detail route) | absent | `read:stock-movement` (write paths run through adjustments, transfers and assembly) | queued write allowed by contract (`SYNC_WRITABLE_ENTITIES` has `stock_movement`); no mobile screen | `apps/server/src/api/modules/stock-movement/SPEC.md` |
| `inventory.adjustments` | inventory | `inventory_adjustment` | `inventory` | `/organization/$orgId/inventory-adjustments`, `/$adjustmentId` | sidebar `inventoryAdjustment`: any of `read/create/update/delete/confirm/cancel:inventory-adjustment`; client `useGetMyPermissions` + `hasPermission` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete/confirm/cancel:inventory-adjustment` | online-only (no sync entity, no mobile screen) | `apps/server/src/api/modules/inventory-adjustment/SPEC.md` |
| `inventory.transfers` | inventory | `inventory_transfer` | `inventory_advanced` | `/organization/$orgId/inventory-transfers`, `/$transferId` | sidebar `inventoryTransfer`: any of `read/create/update/delete/dispatch/receive/return/close_short/cancel/reverse:inventory-transfer`; client `useGetMyPermissions` + `hasPermission` for buttons only | `module.inventory_advanced` | shipped | absent | `read/create/update/delete/cancel/reverse:inventory-transfer`, plus `dispatch/receive/return/close_short:inventory-transfer` on the action routes | online-only (no sync entity, no mobile screen) | `apps/server/src/api/modules/inventory-transfer/` |
| `inventory.batches` | inventory | `batch` | `inventory_advanced` | no route of its own; batch pickers live in inventory-adjustment and assembly-order forms and details | no sidebar entry | `module.inventory_advanced` | partial (embedded only) | absent | `read/create:batch` (status change reuses `update:batch`) | online-only (no sync entity, no mobile screen) | `apps/server/src/api/modules/batch/SPEC.md` |
| `inventory.costing` | inventory | `inventory_costing` | `inventory_costing` | no route; no web feature module exists | no sidebar entry | `module.inventory_costing` | absent (server API only) | absent | `read/convert:inventory-costing` | online-only | `apps/server/src/api/modules/inventory-costing/` |
| `inventory.unit-conversions` | inventory | `unit_conversion` | `inventory` | no route of its own; conversions are consumed by stock-movement math and unit forms | no sidebar entry | `module.inventory` | partial (embedded only) | absent | `read/create/update/delete:unit-conversion` | online-only | `apps/server/src/api/modules/unit-conversion/` |
| `inventory.boms` | inventory | `bill_of_materials` | `inventory` | `/organization/$orgId/boms`, `/boms/new`, `/boms/$bomId`, `/boms/edit/$bomId` | sidebar `billOfMaterials`: any of `read/create/update/delete:bill-of-materials`; client `useResourceAbilities(orgId, "bill-of-materials")` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete:bill-of-materials` (activate/deactivate/set-default reuse `update:bill-of-materials`) | online-only (no sync entity, no mobile screen) | `apps/web` `bill-of-materials-module`; no server SPEC yet |
| `inventory.assembly-orders` | inventory | `assembly_order` | `inventory` | `/organization/$orgId/assembly-orders`, `/new`, `/$orderId`, `/edit/$orderId`, `/copy/$orderId` | sidebar `assemblyOrder`: any of `read/create/update/delete/post/reverse/cancel:assembly-order`; client `useGetMyPermissions` + `hasPermission` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete/post/reverse/cancel:assembly-order` | online-only (no sync entity, no mobile screen) | `apps/server/src/api/modules/assembly-order/` |
| `inventory.assembly-cost-types` | inventory | `assembly_cost_type` | `inventory` | `/organization/$orgId/assembly-cost-types` (list with dialog create/edit) | sidebar `assemblyCostType`: any of `read/create/update/delete:assembly-cost-type`; client `useResourceAbilities(orgId, "assembly-cost-type")` for buttons only | `module.inventory` | shipped | absent | `read/create/update/delete:assembly-cost-type` | online-only (no sync entity, no mobile screen) | `apps/server/src/api/modules/assembly-cost-type/` |

Every sidebar option in the `inventory` heading is accounted for: `item`, `item_category`, `unit`,
`unit_collection`, `warehouse`, `stock_movement`, `assembly_cost_type`, `bill_of_materials`,
`assembly_order`, `inventory_adjustment`, `inventory_transfer` (11 options, in that registry order).
The last four rows of the matrix are resources with no sidebar option today.

## Findings

**F-1 — No inventory destination has a suite gate at the navigation level.** `requiresModuleEnabled`
is set on 11 registry entries, all CRM, HR and tax. No `inventory*` entry sets it, so the inventory
heading renders for every role that holds a matching permission, whatever the organization's suite
state. `apps/server/src/api/modules/sidebar/sidebar.service.ts` says so explicitly: options without
the flag "keep the permission-only behaviour — the sales/purchasing/inventory routes do not enforce
the module gate, so their entries must stay visible".

**F-2 — No inventory endpoint enforces its suite at the API level either.** Across
`apps/server/src/api/modules/` the only entitlement import in this family is
`consumeDocumentQuota` in `assembly-order/deps.ts`, which is a document quota, not a suite check.
`module.inventory`, `module.inventory_advanced` and `module.inventory_costing` are enforced nowhere
on the API. An organization with Inventory off can still read items, post assembly orders or convert
costing methods if its role holds the permission. This is the P0 entitlement gap for my area.

**F-3 — There is no route-level page guard in the web app.** No `RequirePermission`, `PermissionGate`
or `AccessDenied` component exists under `apps/web/src`; the only `beforeLoad` uses in
`routes/organization/$orgId` are redirects (`role.tsx`, `warehouse.tsx`). A page renders for any org
member and its first list call returns 403. "Page-opening permission" therefore means "the sidebar
option rendered", and the real gate is the API.

**F-4 — Sidebar visibility is any-of-all-grantable-actions, not `read`.** `SIDEBAR_TREE` builds each
option's `permissionKeys` from every grantable action of its module, and the sidebar service keeps an
option when the role holds at least one (`gate.hasAny`). So a role holding only `post:assembly-order`
sees the Assembly orders entry, opens the page, and gets a 403 on the list.

**F-5 — Two pages have no client permission check at all**: Items (`item-module` has no
`canRead`/`hasPermission` use) and Stock movements (same). Both call the API and fail there.
Everything else in this area uses the permissions only to show or hide buttons, never to block the
page.

**F-6 — Four resources in this family are dependencies, not destinations, today**:
`unit_conversion`, `warehouse_location` and `batch` are embedded in other screens, and
`inventory_costing` has a server API with no UI at all. Recommendation: keep them embedded-only in
P1 until a screen ships, so App Modes does not advertise a page that does not exist.

## Legacy role visibility changes

- **R-1 — action-only roles lose entries.** If App Modes keys destination visibility off the
  page-opening permission (`read:<resource>`, SPEC §6.4) instead of "any grantable action", every role
  whose inventory grants are action-only loses that sidebar entry. The page is unusable for them
  today, so this is a correction, but it is a visible change and belongs in the P7 release notes
  (#625).
- **R-2 — suite-disabled orgs keep their inventory entries.** Roles that hold `inventory_transfer`
  see Transfers today even with Advanced inventory off, because neither the sidebar option nor the
  API gates on the suite. Once navigation gates on the suite, those entries disappear for those
  organizations. That is intended, but it is a change in what existing users see.
- **R-3 — cost types under a costing gate.** `assembly_cost_type` belongs to suite `inventory`, while
  the costing data it feeds belongs to `inventory_costing`. If a Costing destination is gated by
  `inventory_costing`, cost types stay visible with costing off. The mapping needs a decision before
  P1 defines destinations.

## Compatibility risks

- **C-1 — unit collections share the `unit` permission keys.** A destination mapping that invents
  `read:unit-collection` would not match any key in the catalog. Keep the `unit` resource for both.
- **C-2 — `/warehouse` is a live legacy path** that redirects to `/warehouses`. The P4 shell work
  must keep the redirect or old links break.
- **C-3 — adding API suite gates changes existing behavior** for organizations that have a module off
  but permissions granted. It needs a gate decision recorded in PROGRESS.md before P3 touches the
  server, and it is not a mode-registry change alone.
- **C-4 — stock movements is writable through sync** (`SYNC_WRITABLE_ENTITIES`) even though the web
  page is read-only. A mode that hides Stock movements must not break the sync mutation path for
  offline phones.

## Open questions for #479

- **Q-1** — Is API suite enforcement for inventory (F-2) in scope for P3 (#621), or a separate issue?
  Today no inventory endpoint checks `module.*`, so "APIs stay protected by their own permission and
  suite entitlement" (conflict rules) is not true for this area yet.
- **Q-2** — Do destination visibility keys use `read:<resource>` (SPEC §6.4) even though the sidebar
  uses any-of-all-actions today? That is the R-1 change; I recommend yes and a release note.
- **Q-3** — Where do batches, unit conversions, warehouse locations and inventory costing belong: as
  Inventory/Costing destinations, or embedded-only until a screen ships (F-6)? My recommendation is
  embedded-only.

## Out of this file

`ROLE_MAX_STATEMENTS` and the migration diff (P0-05, P0-06) are Bot-002's part of #618.
