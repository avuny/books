# Item Module: Specification

> **Update this file** whenever a requirement changes: a new error code, a new route, a policy change, or anything else that alters observable behavior.

## 1. Purpose

Items: what the organization buys, sells, stores and assembles. Each item has one category, one base unit and one unit collection, plus per-organization stock settings.

## 2. Domain model

`items` (identity, category, unit pair, `unit_mode`, flags, valuation method, `is_active`) and `item_inventory_settings` (one row per item: `allow_negative_stock`, `reorder_point`). The unit pair is one composite FK `(org_id, unit_collection_id, base_unit_id)`, so the collection always belongs to the same organization and the item's base unit always equals the collection's base unit. Opening stock is **not** stored here: the application orchestrator calls the inventory opening-balance service. Per-warehouse settings are out of scope until the `warehouses` table exists.

## 3. Business rules (all in `item.rules.ts`, pure)

- Create takes **exactly one** of `baseUnitId` (a collection holding only that unit is created in the same transaction, named `"<name> (<symbol>)"`) or `unitCollectionId` (reused; its base unit becomes the item's).
- Each item has a **unit mode**, stored in `items.unit_mode` (`single` | `collection`, CHECK-constrained, NOT NULL), chosen at create and never changed by update. It is derived from the unit field sent (`baseUnitId` = `single`, `unitCollectionId` = `collection`); an optional `unitMode` in the request must match it. Sending both unit fields is a 422. The hidden one-unit collection created for a `single` item is never accepted as a `unitCollectionId` choice (`ITEM_UNIT_COLLECTION_INVALID`). Migration 0085 backfills existing items: a one-unit collection named `"<unit name> (<symbol>)"` is `single`, every other item is `collection`.
- The category must exist in the organization and be active (`ITEM_CATEGORY_INVALID`). The base unit must exist and be active (`ITEM_UNIT_INVALID`). The collection must exist in the organization (`ITEM_UNIT_COLLECTION_INVALID`).
- Names are unique per organization, case-insensitively (`ITEM_NAME_TAKEN`).
- Batch tracking requires inventory tracking (`ITEM_BATCH_REQUIRES_TRACKING`), also when a PATCH turns inventory tracking off while batches are tracked.
- **Unit lock on update (U0)**: update never changes the unit mode, base unit or collection. Sending a different `unitCollectionId` or `baseUnitId` is refused with `ITEM_UNIT_MODE_LOCKED` (409). A different `baseUnitId` on an item with any transaction is `ITEM_BASE_UNIT_LOCKED` (409). Sending the value the item already has is not a change. Switching mode or unit is a later explicit migration (permission `migrate-units:item`), not part of update.
- **Any-transaction check**: `itemHasAnyTransaction` (`item-transactions.ts`, wired in `deps.ts`) is true when the item has a row in any of: stock movement lines (posted movements and opening stock), inventory transfer and adjustment lines, sales order/delivery/invoice lines, purchase order/shipment/receipt/return lines, vendor bill and supplier credit note lines, assembly order components/outputs/consumptions, batches, bill of materials lines, or a BOM as its output. The document status does not matter (draft, open and cancelled count).
- **Locked fields**: `isInventoryTracked`, `isBatchTracked`, `isExpiryTracked` and `inventoryValuationMethod` cannot change once the item has any transaction (`ITEM_LOCKED_FIELD`). Only fields whose value really changes count. History comes from the `ItemStockHistory` port (`hasAnyTransaction`; the Dummy answers "no history"). Delete still uses `hasMovements` (posted stock history).
- Items with history are deactivated, never deleted (`ITEM_HAS_HISTORY`).
- Quantities (`reorderPoint`) are decimal strings fitting numeric(18,6), in the item's base unit.
- Transaction discipline: all checks run before the first write. A failure found after a write (lost name race) uses `abort(...)` so the transaction rolls back and no orphan collection is left.
- Deleting an item leaves its automatic collection in place (collections can be shared and have no owner).

## 4. Routes (permission resource `item`)

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/organizations/{orgId}/items` | `read:item` | filters `search`, `categoryId` (+`includeSubcategories`, default true), `isActive` |
| GET | `/organizations/{orgId}/item-options` | `read:item` | pickers: active items, id + name, cursor paging |
| GET | `/organizations/{orgId}/items/lookup?code=&warehouseId=` | `read:item` | exact lookup for scanning: the active item whose barcode (checked first) or SKU (case-insensitive) equals `code`, else `null`. One call per scan. Returns the sale option shape (below). Registered before `{itemId}` |
| GET | `/organizations/{orgId}/item-sale-options?search=&warehouseId=&limit=` | `read:item` | sale picker rows: id, name, SKU, barcode, selling price, base unit, `stockOnHand` (on hand minus reserved in the warehouse, or all physical warehouses; null when not inventory tracked) and `units` (base unit first with factor 1, then the other collection units). `search` matches name, SKU or barcode by contains. Max 50 |
| GET | `/organizations/{orgId}/items/{itemId}` | `read:item` | with category name, base unit, settings |
| POST | `/organizations/{orgId}/items` | `create:item` | |
| PATCH | `/organizations/{orgId}/items/{itemId}` | `update:item` | only provided fields are written |
| DELETE | `/organizations/{orgId}/items/{itemId}` | `delete:item` | only without stock history |
| POST | `/organizations/{orgId}/items/{itemId}/unit-migration/preview` | `migrate_units:item` | rule R-B: what a move to a unit or collection would change. Writes nothing (§9) |
| POST | `/organizations/{orgId}/items/{itemId}/unit-migration/apply` | `migrate_units:item` | rule R-B: applies a confirmed preview in one transaction, with an audit row (§9) |

## 5. Error codes

| Code | HTTP | Description |
|---|---|---|
| `ITEM_NOT_FOUND` | 404 | Item missing or in another organization |
| `ITEM_NAME_TAKEN` | 409 | Name already used in the organization |
| `ITEM_CATEGORY_INVALID` | 422 | Category missing, inactive or foreign |
| `ITEM_UNIT_INVALID` | 422 | Base unit missing or inactive |
| `ITEM_UNIT_COLLECTION_INVALID` | 422 | Collection missing or foreign |
| `ITEM_UNIT_COLLECTION_SINGLE_ITEM` | 422 | The collection exists but backs a single-unit item, so it is not a legal choice (#1843) |
| `ITEM_BATCH_REQUIRES_TRACKING` | 422 | Batch tracking without inventory tracking |
| `ITEM_UNIT_PRICE_UNIT_INVALID` | 422 | A per-unit price names the base unit or a unit outside the item's collection |
| `ITEM_OPENING_STOCK_UNIT_INVALID` | 422 | An opening stock line names a unit outside the item's collection |
| `ITEM_LOCKED_FIELD` | 409 | Tracking or valuation field changed after the item has any transaction |
| `ITEM_UNIT_MODE_LOCKED` | 409 | Update tried to change the unit mode, base unit or collection |
| `ITEM_BASE_UNIT_LOCKED` | 409 | Update tried to change the base unit of an item with any transaction |
| `ITEM_HAS_HISTORY` | 409 | Delete refused, deactivate instead |
| `ITEM_UNIT_MIGRATION_BLOCKED` | 409 | The migration's preview lists at least one blocker; `meta.blockers` carries them |
| `ITEM_UNIT_MIGRATION_PREVIEW_STALE` | 409 | The item changed (or the token expired) since the preview was taken |
| `ITEM_UNIT_MIGRATION_PREVIEW_INVALID` | 409 | The apply body is not a preview this item could have returned |
| `ITEM_UNIT_MIGRATION_FACTOR_LOCKED` | 422 | The request supplies a factor for a unit the target collection already carries |

## 6. Files

```
item/
├── SPEC.md
├── deps.ts                 # wires unit + category repositories into the service
├── index.ts
├── testing.ts              # DummyStockHistory, DummyItemActivityLog
├── item.errors.ts
├── item.error-map.ts
├── item.mapper.ts
├── item.repository.ts
├── item.rules.ts           # PURE rules injected into the service
├── item.service.ts         # orchestration only
├── item.types.ts
├── item.rules.spec.ts
├── item.service.spec.ts
├── hono-routes/
└── __tests__/item.routes.test.ts
```

## 7. Per-unit prices (added 2026-11-27)

Buying or selling a ton can cost less than 1000 x 1 kg, so an item can carry optional prices for
each OTHER unit of its unit collection.

- Table `item_unit_prices` (migration `0029_item_unit_prices`): one row per (item, unit), nullable
  `cost_price` and `selling_price`, at least one set, both >= 0. Prices are per 1 of THAT unit, major
  units. `ON DELETE CASCADE` from the item.
- The base unit's prices stay on `items.cost_price` / `items.selling_price` (unchanged). A row for the
  base unit is refused (`ITEM_UNIT_PRICE_UNIT_INVALID`); so is a unit outside the collection.
- API: `unitPrices: [{ unitId, costPrice?, sellingPrice? }]` on create and update; `ItemDto.unitPrices`
  is `[{ unit, costPrice, sellingPrice }]` (empty when none). On update the array REPLACES the whole
  set (`[]` clears it; omit the field to keep it). Changing the item's unit collection clears the old
  rows unless a new `unitPrices` is sent.
- A new single-unit collection (created from `baseUnitId`) has no other unit, so prices need an
  existing `unitCollectionId`.
- Prices are DEFAULTS that prefill lines of purchase and sales documents; those modules do not read
  them yet (nothing consumes `unitPrices` server-side beyond storing and returning them).

## 8. Opening stock lines: unit and posting date (added 2026-11-27)

`openingStock.lines[]` accepts, besides `locationId`, `quantity`, `cost`, `manufacturedOn`, `batch`:

- `unitId` (optional): the collection unit `quantity` and `cost` are entered in. Default: base unit.
  The server stores BASE-unit quantities: `quantity * factor`; the cost becomes `cost / factor` per base
  unit (BigInt decimal math, 6 decimals, half up: `item-unit.rules.ts`). The cost layer and journal
  value come from the ENTERED quantity x entered cost, so converting does not change the value.
- `postedAt` (optional, date or datetime): this line's posting date. Falls back to
  `openingStock.postedAt`, then to now.
- Lines are grouped by posting date; each group is one `opening` stock movement. The first group uses
  the item as `sourceId` (so opening stock is still "posted once" per item); later groups use a fresh
  UUID as `sourceId`. Each group posts its own opening-balance journal entry for its lines.

## 9. Unit migration (rule R-B, added 2026-12-10)

An item's unit mode, base unit and collection are locked at create (§3). A change goes through one
explicit path: preview, then apply.

- **Preview** (`POST .../unit-migration/preview`, `migrate_units:item`) takes the same target body as
  create (`unitMode` plus exactly one of `baseUnitId` / `unitCollectionId`, and `factors` for units the
  target collection does not have yet). It returns both sides, the factor, what would be affected
  (stock balances, cost layers, batches, transaction rows), which per-unit prices are kept or cleared,
  the item's base prices after the move, and the blocker list. It writes nothing, so it is safe to run
  as often as the user likes.
- **Supplied factors are only for units the target does not carry yet**: the target collection's own
  rows are the authority for any unit it already carries, and a request that restates one is refused
  with `ITEM_UNIT_MIGRATION_FACTOR_LOCKED` (422, naming the unit) rather than quietly obeyed. Without
  this, a body could set the ratio that the money arithmetic divides by, so the preview and the apply
  would agree with each other while both disagreed with the stored collection.
- **Apply** (`POST .../unit-migration/apply`) takes the same body plus `previewToken` and
  `confirm: true`. It recomputes the preview inside the transaction and compares the token
  (`ITEM_UNIT_MIGRATION_PREVIEW_STALE` when they differ, and when the 15-minute TTL has passed;
  `ITEM_UNIT_MIGRATION_PREVIEW_INVALID` when the body is not a preview this item could have returned).
  The token's digest covers `{itemId, preview, expiresAt}`, so the expiry is not a prefix that can be
  rewritten: an expiry further out than the TTL from now is refused even when the digest matches, and
  the 15-minute bound is enforced rather than stated.
  Anything with a blocker is refused (`ITEM_UNIT_MIGRATION_BLOCKED`, blockers in `meta`). One
  transaction writes the item, its prices, the converted quantities, the one-unit collection when the
  target is a single unit, and the `item_unit_migrations` audit row; the `item.unit_migrated` event is
  logged after the commit.
- **Base unit and transactions**: a base unit change is refused once the item has ANY transaction
  (`BASE_UNIT_LOCKED` blocker; the same rule U0 enforces on update). A mode switch that keeps the base
  unit is allowed with transactions, and changes no quantity.
- **Money**: a conversion factor is base units per 1 of its unit, so the preview's `factor` is new base
  units per 1 old base unit (`r`). The value of the same physical quantity does not change:
  `qty_old * price_old = qty_new * price_new` with `qty_new = qty_old * r`, so
  `price_new = price_old / r` (the existing `toBaseUnitPrice`). Example: 120 per piece moved to a base
  of box-of-12 has `r = 1/12`, so the price per box is `120 / (1/12) = 1440`, and 12 pieces at 120 is the
  same 1440 as one box at 1440. Per-unit prices need no arithmetic: a row is money per 1 of its own
  unit, which the base unit does not change, and `price(U) = basePrice * factor(U)` scales both sides by
  `r`. A row is cleared when the target does not have its unit, and when its unit becomes the new base,
  because a per-unit price may never name the base (§7).
- **Audit**: `item_unit_migrations` is append-only (from/to mode, base units and collections, the
  preview as it was shown, who applied it, when). History is never rewritten: document lines keep their
  own unit and factor snapshot.
- **Files**: `item-unit-migration.service.ts` (preview and apply), `hono-routes/unit-migration.route.ts`,
  `item-transactions.ts` (`countItemTransactionRows`), `item.repository.ts`
  (`countUnitMigrationFootprint`, `convertInventoryQuantities`, `convertCostLayerQuantities`,
  `insertUnitMigration`), `item-unit.rules.ts` (`toBaseQuantity`, `toBaseUnitPrice`).
- **Adding a route here**: `handleResult` returns the union of the statuses in the `errorMap` it is
  given, and Hono checks that union against the statuses the route declares. A map shared by two routes
  that answer different codes fails the build (the preview answers 403/404/422, the apply adds 409), so
  give each route its own map and declare exactly the codes it can answer.
