/** Source of a cost determination. DERIVED from @avuny/contracts. */
export declare const inventoryCostSourceEnum: import("drizzle-orm/pg-core").PgEnum<["DOCUMENT", "USER", "INHERITED", "CONFIRMED_PROPOSAL", "METHOD", "CONVERSION"]>;
export declare const inventoryCostEntryKindEnum: import("drizzle-orm/pg-core").PgEnum<["RECEIPT", "ISSUE", "REVERSAL_IN", "REVERSAL_OUT", "REVALUATION", "CONVERSION"]>;
export declare const inventoryCostAllocationKindEnum: import("drizzle-orm/pg-core").PgEnum<["ISSUE", "CONVERSION"]>;
/**
 * INVENTORY_COST_LAYERS: cost-bearing receipt or transfer layers for one item/location pool.
 * Flow: the valuation workflow creates a layer when costable stock enters a stockable location.
 * Each separate receipt creates a separate layer even when it references the same physical Batch.
 * A transfer creates destination layers that retain their source layer through origin_cost_layer_id.
 * Layers are consumed in FIFO order; remaining_qty and remaining_value are mutable projections,
 * while the original receipt quantity/value and source references remain unchanged.
 * Integrity: organization-scoped composite FKs keep the layer attached to its InventoryItem,
 * optional InventoryItemBatch, source movement line, and optional origin cost layer. Partial unique
 * indexes prevent duplicate base or transfer-derived layers for the same source event and pool.
 * Quantity and value bounds are checked; currency is stored with the layer's valuation amount.
 * Not expressible here: the optional batch association is required exactly for batch-tracked items;
 * source movement direction/location must match the destination InventoryItem; origin layers must
 * belong to the transfer's source item/batch; received_at must reflect the source movement's
 * posted_at; FIFO ordering/locking, currency conversion, proportional value allocation, and updates
 * to the physical inventory projections belong to the valuation/stock movement workflows.
 */
export declare const inventoryCostLayers: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "inventory_cost_layers";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        inventoryItemId: import("drizzle-orm/pg-core").PgColumn<{
            name: "inventory_item_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        itemId: import("drizzle-orm/pg-core").PgColumn<{
            name: "item_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        inventoryItemBatchId: import("drizzle-orm/pg-core").PgColumn<{
            name: "inventory_item_batch_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        sourceMovementLineId: import("drizzle-orm/pg-core").PgColumn<{
            name: "source_movement_line_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        originCostLayerId: import("drizzle-orm/pg-core").PgColumn<{
            name: "origin_cost_layer_id";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        receivedQty: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        remainingQty: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        receivedValue: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        remainingValue: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        currency: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgChar";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            length: 3;
        }>;
        receivedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "received_at";
            tableName: "inventory_cost_layers";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        costSource: import("drizzle-orm/pg-core").PgColumn<{
            name: "cost_source";
            tableName: "inventory_cost_layers";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "DOCUMENT" | "USER" | "INHERITED" | "CONFIRMED_PROPOSAL" | "METHOD" | "CONVERSION";
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["DOCUMENT", "USER", "INHERITED", "CONFIRMED_PROPOSAL", "METHOD", "CONVERSION"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isZeroCost: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_zero_cost";
            tableName: "inventory_cost_layers";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        needsReview: import("drizzle-orm/pg-core").PgColumn<{
            name: "needs_review";
            tableName: "inventory_cost_layers";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type InventoryCostLayer = typeof inventoryCostLayers.$inferSelect;
export type NewInventoryCostLayer = typeof inventoryCostLayers.$inferInsert;
/**
 * INVENTORY_COST_ALLOCATIONS: immutable records of cost layers consumed by outgoing movement lines.
 * Flow: the valuation workflow inserts one allocation for each cost layer consumed by an outgoing
 * stock movement line. A line may consume multiple layers; quantities and monetary values are
 * aggregated to one row per movement-line/layer pair. Allocations provide the historical cost basis
 * for COGS and other inventory issues. A reversal of an inbound movement consumes the corresponding
 * original layer; a reversal of an outbound movement restores value through a new derived cost layer.
 * Integrity: organization-scoped composite FKs bind each allocation to its outgoing movement line
 * and cost layer. A unique key prevents duplicate allocations for the same line/layer pair. Allocated
 * quantity must be positive and allocated value cannot be negative. Currency is inherited from the
 * referenced cost layer and must not be changed after posting.
 * Not expressible here: the movement line must be an outgoing movement from the cost layer's
 * InventoryItem/location; allocated quantity/value cannot exceed the layer's available amount across
 * all allocations; allocations are append-only; reversal pairing and restoration of layer balances;
 * FIFO order and atomic balance updates belong to the valuation workflow.
 */
/**
 * INVENTORY_COST_POOLS: weighted average pool, one per item per organization (scope_warehouse_id
 * null, decision W1). Holds quantity and value as exact numbers; the average is derived.
 * Flow: created on the first costed WAC entry of an item or by conversion. Mutated only by the
 * valuation engine under a row lock, in the same transaction as the stock movement (SPEC R41).
 * Not expressible here: pool quantity equals the sum of entry deltas and the sum of the item's
 * inventory_items.on_hand_qty. The engine and the reconciliation check enforce this (SPEC 5.3).
 */
export declare const inventoryCostPools: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "inventory_cost_pools";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        itemId: import("drizzle-orm/pg-core").PgColumn<{
            name: "item_id";
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        scopeWarehouseId: import("drizzle-orm/pg-core").PgColumn<{
            name: "scope_warehouse_id";
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        currency: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgChar";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            length: 3;
        }>;
        onHandQty: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        totalValue: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_pools";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        avgUnitCost: import("drizzle-orm/pg-core").PgColumn<{
            name: "avg_unit_cost";
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        lastUnitCost: import("drizzle-orm/pg-core").PgColumn<{
            name: "last_unit_cost";
            tableName: "inventory_cost_pools";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        seq: import("drizzle-orm/pg-core").PgColumn<{
            name: "seq";
            tableName: "inventory_cost_pools";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type InventoryCostPool = typeof inventoryCostPools.$inferSelect;
export type NewInventoryCostPool = typeof inventoryCostPools.$inferInsert;
/**
 * INVENTORY_COST_ENTRIES: append only ledger of every change to a pool. Never updated or deleted.
 * A reversal is a new entry with reverses_entry_id. Each entry stores qty_after and value_after so
 * any point in time can be replayed. seq is strictly increasing per pool (assigned under the pool lock).
 * Money is bigint minor units. unit_cost is a display value only (SPEC R14).
 */
export declare const inventoryCostEntries: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "inventory_cost_entries";
    schema: undefined;
    columns: {
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        poolId: import("drizzle-orm/pg-core").PgColumn<{
            name: "pool_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        itemId: import("drizzle-orm/pg-core").PgColumn<{
            name: "item_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        movementLineId: import("drizzle-orm/pg-core").PgColumn<{
            name: "movement_line_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        kind: import("drizzle-orm/pg-core").PgColumn<{
            name: "kind";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "CONVERSION" | "RECEIPT" | "ISSUE" | "REVERSAL_IN" | "REVERSAL_OUT" | "REVALUATION";
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["RECEIPT", "ISSUE", "REVERSAL_IN", "REVERSAL_OUT", "REVALUATION", "CONVERSION"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        qtyDelta: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        valueDelta: import("drizzle-orm/pg-core").PgColumn<{
            name: "value_delta";
            tableName: "inventory_cost_entries";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        qtyAfter: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        valueAfter: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        unitCost: import("drizzle-orm/pg-core").PgColumn<{
            name: "unit_cost";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        seq: import("drizzle-orm/pg-core").PgColumn<{
            name: "seq";
            tableName: "inventory_cost_entries";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        costSource: import("drizzle-orm/pg-core").PgColumn<{
            name: "cost_source";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "DOCUMENT" | "USER" | "INHERITED" | "CONFIRMED_PROPOSAL" | "METHOD" | "CONVERSION";
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["DOCUMENT", "USER", "INHERITED", "CONFIRMED_PROPOSAL", "METHOD", "CONVERSION"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isZeroCost: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_zero_cost";
            tableName: "inventory_cost_entries";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        zeroCostReason: import("drizzle-orm/pg-core").PgColumn<{
            name: "zero_cost_reason";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        proposedValueMinor: import("drizzle-orm/pg-core").PgColumn<{
            name: "proposed_value_minor";
            tableName: "inventory_cost_entries";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        sourceEntryId: import("drizzle-orm/pg-core").PgColumn<{
            name: "source_entry_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        reversesEntryId: import("drizzle-orm/pg-core").PgColumn<{
            name: "reverses_entry_id";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        currency: import("drizzle-orm/pg-core").PgColumn<{
            name: "currency";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgChar";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {
            length: 3;
        }>;
        effectiveAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        isBackdated: import("drizzle-orm/pg-core").PgColumn<{
            name: "is_backdated";
            tableName: "inventory_cost_entries";
            dataType: "boolean";
            columnType: "PgBoolean";
            data: boolean;
            driverParam: boolean;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_entries";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdBy: import("drizzle-orm/pg-core").PgColumn<{
            name: "created_by";
            tableName: "inventory_cost_entries";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type InventoryCostEntry = typeof inventoryCostEntries.$inferSelect;
export type NewInventoryCostEntry = typeof inventoryCostEntries.$inferInsert;
export declare const inventoryCostAllocations: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "inventory_cost_allocations";
    schema: undefined;
    columns: {
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_allocations";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_allocations";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        orgId: import("drizzle-orm/pg-core").PgColumn<{
            name: "org_id";
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        outgoingMovementLineId: import("drizzle-orm/pg-core").PgColumn<{
            name: "outgoing_movement_line_id";
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        costLayerId: import("drizzle-orm/pg-core").PgColumn<{
            name: "cost_layer_id";
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        kind: import("drizzle-orm/pg-core").PgColumn<{
            name: "kind";
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgEnumColumn";
            data: "CONVERSION" | "ISSUE";
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: ["ISSUE", "CONVERSION"];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        conversionEntryId: import("drizzle-orm/pg-core").PgColumn<{
            name: "conversion_entry_id";
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        allocatedQty: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_allocations";
            dataType: "string";
            columnType: "PgNumeric";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        allocatedValue: import("drizzle-orm/pg-core").PgColumn<{
            name: string;
            tableName: "inventory_cost_allocations";
            dataType: "number";
            columnType: "PgBigInt53";
            data: number;
            driverParam: string | number;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type InventoryCostAllocation = typeof inventoryCostAllocations.$inferSelect;
export type NewInventoryCostAllocation = typeof inventoryCostAllocations.$inferInsert;
//# sourceMappingURL=inventory-costing.d.ts.map