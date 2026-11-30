export declare const unitsRelations: import("drizzle-orm").Relations<"units", {
    organization: import("drizzle-orm").One<"organizations", false>;
    collectionUnits: import("drizzle-orm").Many<"unit_collection_units">;
}>;
export declare const unitCollectionsRelations: import("drizzle-orm").Relations<"unit_collections", {
    organization: import("drizzle-orm").One<"organizations", true>;
    baseUnit: import("drizzle-orm").One<"units", true>;
    units: import("drizzle-orm").Many<"unit_collection_units">;
    items: import("drizzle-orm").Many<"items">;
}>;
export declare const unitCollectionUnitsRelations: import("drizzle-orm").Relations<"unit_collection_units", {
    collection: import("drizzle-orm").One<"unit_collections", true>;
    unit: import("drizzle-orm").One<"units", true>;
}>;
export declare const itemCategoriesRelations: import("drizzle-orm").Relations<"item_categories", {
    organization: import("drizzle-orm").One<"organizations", true>;
    parent: import("drizzle-orm").One<"item_categories", false>;
    children: import("drizzle-orm").Many<"item_categories">;
    items: import("drizzle-orm").Many<"items">;
}>;
export declare const itemsRelations: import("drizzle-orm").Relations<"items", {
    organization: import("drizzle-orm").One<"organizations", true>;
    baseUnit: import("drizzle-orm").One<"units", true>;
    unitCollection: import("drizzle-orm").One<"unit_collections", true>;
    category: import("drizzle-orm").One<"item_categories", true>;
    inventorySettings: import("drizzle-orm").One<"item_inventory_settings", false>;
    warehouseSettings: import("drizzle-orm").Many<"item_warehouse_settings">;
}>;
export declare const itemInventorySettingsRelations: import("drizzle-orm").Relations<"item_inventory_settings", {
    item: import("drizzle-orm").One<"items", true>;
}>;
export declare const itemWarehouseSettingsRelations: import("drizzle-orm").Relations<"item_warehouse_settings", {
    item: import("drizzle-orm").One<"items", true>;
}>;
//# sourceMappingURL=relations.d.ts.map