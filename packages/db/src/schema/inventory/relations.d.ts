/** All Drizzle relations for the inventory domain live in this file. */
export declare const batchesRelations: import("drizzle-orm").Relations<"batches", {
    item: import("drizzle-orm").One<"items", true>;
    inventoryItemBatches: import("drizzle-orm").Many<"inventory_item_batches">;
    movementLines: import("drizzle-orm").Many<"stock_movement_lines">;
}>;
export declare const inventoryItemsRelations: import("drizzle-orm").Relations<"inventory_items", {
    item: import("drizzle-orm").One<"items", true>;
    warehouse: import("drizzle-orm").One<"warehouses", true>;
    location: import("drizzle-orm").One<"warehouse_locations", true>;
    batches: import("drizzle-orm").Many<"inventory_item_batches">;
    reservationAllocations: import("drizzle-orm").Many<"inventory_reservation_allocations">;
    costLayers: import("drizzle-orm").Many<"inventory_cost_layers">;
}>;
export declare const inventoryItemBatchesRelations: import("drizzle-orm").Relations<"inventory_item_batches", {
    inventoryItem: import("drizzle-orm").One<"inventory_items", true>;
    batch: import("drizzle-orm").One<"batches", true>;
    reservationAllocations: import("drizzle-orm").Many<"inventory_reservation_allocations">;
    costLayers: import("drizzle-orm").Many<"inventory_cost_layers">;
}>;
export declare const stockMovementsRelations: import("drizzle-orm").Relations<"stock_movements", {
    lines: import("drizzle-orm").Many<"stock_movement_lines">;
    reversalOf: import("drizzle-orm").One<"stock_movements", false>;
    reversals: import("drizzle-orm").Many<"stock_movements">;
}>;
export declare const stockMovementLinesRelations: import("drizzle-orm").Relations<"stock_movement_lines", {
    movement: import("drizzle-orm").One<"stock_movements", true>;
    item: import("drizzle-orm").One<"items", true>;
    batch: import("drizzle-orm").One<"batches", false>;
    fromLocation: import("drizzle-orm").One<"warehouse_locations", true>;
    toLocation: import("drizzle-orm").One<"warehouse_locations", true>;
    sourceCostLayers: import("drizzle-orm").Many<"inventory_cost_layers">;
    costAllocations: import("drizzle-orm").Many<"inventory_cost_allocations">;
}>;
export declare const inventoryReservationsRelations: import("drizzle-orm").Relations<"inventory_reservations", {
    allocations: import("drizzle-orm").Many<"inventory_reservation_allocations">;
}>;
export declare const inventoryReservationAllocationsRelations: import("drizzle-orm").Relations<"inventory_reservation_allocations", {
    reservation: import("drizzle-orm").One<"inventory_reservations", true>;
    inventoryItem: import("drizzle-orm").One<"inventory_items", true>;
    inventoryItemBatch: import("drizzle-orm").One<"inventory_item_batches", false>;
}>;
export declare const inventoryCostLayersRelations: import("drizzle-orm").Relations<"inventory_cost_layers", {
    inventoryItem: import("drizzle-orm").One<"inventory_items", true>;
    inventoryItemBatch: import("drizzle-orm").One<"inventory_item_batches", false>;
    sourceMovementLine: import("drizzle-orm").One<"stock_movement_lines", true>;
    originCostLayer: import("drizzle-orm").One<"inventory_cost_layers", false>;
    derivedLayers: import("drizzle-orm").Many<"inventory_cost_layers">;
    allocations: import("drizzle-orm").Many<"inventory_cost_allocations">;
}>;
export declare const inventoryCostAllocationsRelations: import("drizzle-orm").Relations<"inventory_cost_allocations", {
    costLayer: import("drizzle-orm").One<"inventory_cost_layers", true>;
    outgoingMovementLine: import("drizzle-orm").One<"stock_movement_lines", false>;
}>;
export declare const inventoryAdjustmentReasonsRelations: import("drizzle-orm").Relations<"inventory_adjustment_reasons", {
    adjustments: import("drizzle-orm").Many<"inventory_adjustments">;
}>;
export declare const inventoryAdjustmentsRelations: import("drizzle-orm").Relations<"inventory_adjustments", {
    warehouse: import("drizzle-orm").One<"warehouses", true>;
    reason: import("drizzle-orm").One<"inventory_adjustment_reasons", true>;
    creator: import("drizzle-orm").One<"users", false>;
    confirmer: import("drizzle-orm").One<"users", false>;
    stockMovement: import("drizzle-orm").One<"stock_movements", false>;
    journalEntry: import("drizzle-orm").One<"journal_entries", false>;
    lines: import("drizzle-orm").Many<"inventory_adjustment_lines">;
}>;
export declare const inventoryAdjustmentLinesRelations: import("drizzle-orm").Relations<"inventory_adjustment_lines", {
    adjustment: import("drizzle-orm").One<"inventory_adjustments", true>;
    item: import("drizzle-orm").One<"items", true>;
    location: import("drizzle-orm").One<"warehouse_locations", true>;
    unit: import("drizzle-orm").One<"units", true>;
    baseUnit: import("drizzle-orm").One<"units", true>;
    batch: import("drizzle-orm").One<"batches", false>;
}>;
//# sourceMappingURL=relations.d.ts.map