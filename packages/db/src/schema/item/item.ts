import { sql } from "drizzle-orm"
import {
    boolean,
    check,
    foreignKey,
    index,
    integer,
    jsonb,
    pgEnum,
    pgTable,
    text,
    unique,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core"
import {
    DEFAULT_INVENTORY_VALUATION_METHOD,
    INVENTORY_VALUATION_METHODS,
    ITEM_BARCODE_MAX_LENGTH,
    ITEM_BARCODE_MIN_LENGTH,
    ITEM_NAME_MAX_LENGTH,
    ITEM_UNIT_MODES,
    ITEM_NAME_MIN_LENGTH,
    ITEM_SKU_MAX_LENGTH,
    ITEM_SKU_MIN_LENGTH,
} from "@avuny/contracts/item"
import { SHELF_LIFE_UNITS } from "@avuny/contracts/batch"
import { lengthBetween, pk, quantity, timestamptz, timestamps } from "../_helpers.js"
import { users } from "../user/users.js"
import { orgRef } from "../organization/organizations.js"
import { itemCategories } from "./item-category.js"
import { taxClasses } from "../tax/tax-config.js"
import { unitCollections, units } from "./unit.js"

/** Cost method for stock leaving the warehouse. DERIVED from @avuny/contracts. */
export const inventoryValuationMethodEnum = pgEnum(
    "inventory_valuation_method",
    INVENTORY_VALUATION_METHODS
)
export type InventoryValuationMethod =
    (typeof inventoryValuationMethodEnum.enumValues)[number]

/** How the item holds its units: one unit or a collection. Chosen at create, never changes (U0). */
export type ItemUnitMode = (typeof ITEM_UNIT_MODES)[number]

export const shelfLifeUnitEnum = pgEnum("shelf_life_unit", SHELF_LIFE_UNITS)
export type ShelfLifeUnit = (typeof shelfLifeUnitEnum.enumValues)[number]

/**
 * ITEMS: what the organization buys, sells, stores and assembles.
 *
 * Opening stock is NOT stored here. The create-item flow collects opening quantity and
 * rate, then the application orchestrator calls the inventory opening-balance service,
 * which writes a stock movement.
 *
 * Integrity:
 *  - fk_item_unit_collection is one composite FK on (org_id, unit_collection_id,
 *    base_unit_id). It guarantees the collection belongs to the same organization AND that
 *    items.base_unit_id equals the collection's base unit, so the two can never disagree.
 *  - fk_item_category: the category belongs to the same organization. An item always has
 *    exactly one explicit category (NOT NULL). RESTRICT: a used category cannot be deleted.
 *  - Item names are unique per organization, case-insensitively.
 *  - sku (optional) is unique per organization, case-insensitively; barcode (optional) is
 *    unique per organization, exact match. Both are text (leading zeros are kept), stored
 *    trimmed (service rule). Null values never collide. One barcode per item.
 *  - Batch tracking requires inventory tracking.
 *  - Items are deactivated (is_active), never deleted once they have history.
 *
 * Service rules (not expressible here): base_unit_id, is_inventory_tracked,
 * is_batch_tracked and inventory_valuation_method are locked once the item has any stock
 * movement, because stored quantities and costs depend on them.
 *
 * Search: lower(name) is indexed for exact/prefix lookups. For "contains" search add the
 * pg_trgm extension and a GIN index (needs a custom migration).
 */
export const items = pgTable(
    "items",
    {
        id: pk(),
        orgId: orgRef(),
        name: text("name").notNull(),
        description: text("description"),
        sku: text("sku"),
        barcode: text("barcode"),

        baseUnitId: uuid("base_unit_id").notNull(),
        unitCollectionId: uuid("unit_collection_id").notNull(),
        categoryId: uuid("category_id").notNull(),
        unitMode: text("unit_mode").$type<ItemUnitMode>().notNull(),
        /**
         * The item's tax class (#1396). Null means the item declares none and classification falls through to
         * its category's class, then to the organization default rule. It is a class, never a rate: the rate
         * comes from the rule the class matches.
         */
        taxClassId: uuid("tax_class_id"),

        canAssembled: boolean("can_assembled").notNull().default(false),
        isReturnable: boolean("is_returnable").notNull().default(true),
        isInventoryTracked: boolean("is_inventory_tracked").notNull().default(true),
        isBatchTracked: boolean("is_batch_tracked").notNull().default(false),
        isExpiryTracked: boolean("is_expiry_tracked").notNull().default(false),

        inventoryValuationMethod: inventoryValuationMethodEnum(
            "inventory_valuation_method"
        )
            .notNull()
            .default(DEFAULT_INVENTORY_VALUATION_METHOD),
        /** Default purchase price per base unit, decimal in major units. Prefills order lines; editable there. */
        costPrice: quantity("cost_price"),
        /** Default selling price per base unit, decimal in major units. */
        sellingPrice: quantity("selling_price"),
        isActive: boolean("is_active").notNull().default(true),
        ...timestamps(),
    },
    (t) => [
        // FK target for the settings tables below.
        unique("ux_item_org_id").on(t.orgId, t.id),
        foreignKey({
            name: "fk_item_unit_collection",
            columns: [t.orgId, t.unitCollectionId, t.baseUnitId],
            foreignColumns: [
                unitCollections.orgId,
                unitCollections.id,
                unitCollections.baseUnitId,
            ],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_item_category",
            columns: [t.orgId, t.categoryId],
            foreignColumns: [itemCategories.orgId, itemCategories.id],
        }).onDelete("restrict"),
        foreignKey({
            name: "fk_item_tax_class",
            columns: [t.orgId, t.taxClassId],
            foreignColumns: [taxClasses.orgId, taxClasses.id],
        }).onDelete("restrict"),
        uniqueIndex("ux_item_org_name").on(t.orgId, sql`lower(${t.name})`),
        uniqueIndex("ux_item_org_sku")
            .on(t.orgId, sql`lower(${t.sku})`)
            .where(sql`${t.sku} is not null`),
        uniqueIndex("ux_item_org_barcode")
            .on(t.orgId, t.barcode)
            .where(sql`${t.barcode} is not null`),
        index("ix_item_org_category").on(t.orgId, t.categoryId),
        index("ix_item_unit_collection").on(t.unitCollectionId),
        check(
            "ck_item_unit_mode",
            sql`${t.unitMode} in (${sql.raw(ITEM_UNIT_MODES.map((m) => `'${m}'`).join(", "))})`
        ),
        check("ck_item_prices_non_negative", sql`(${t.costPrice} is null or ${t.costPrice} >= 0) and (${t.sellingPrice} is null or ${t.sellingPrice} >= 0)`),
        check(
            "ck_item_name_len",
            lengthBetween(t.name, ITEM_NAME_MIN_LENGTH, ITEM_NAME_MAX_LENGTH)
        ),
        check(
            "ck_item_sku_len",
            sql`${t.sku} is null or ${lengthBetween(t.sku, ITEM_SKU_MIN_LENGTH, ITEM_SKU_MAX_LENGTH)}`
        ),
        check(
            "ck_item_barcode_len",
            sql`${t.barcode} is null or ${lengthBetween(t.barcode, ITEM_BARCODE_MIN_LENGTH, ITEM_BARCODE_MAX_LENGTH)}`
        ),
        check(
            "ck_item_batch_requires_tracking",
            sql`NOT ${t.isBatchTracked} OR ${t.isInventoryTracked}`
        ),
        check(
            "ck_item_expiry_requires_batch_and_tracking",
            sql`NOT ${t.isExpiryTracked} OR (${t.isInventoryTracked} AND ${t.isBatchTracked})`
        ),
    ]
)

/**
 * ITEM_INVENTORY_SETTINGS: organization-wide stock behaviour of an item (one row per
 * item). Per-warehouse values live in item_warehouse_settings and override these.
 *
 *   allow_negative_stock: default false; when true, issues may exceed on-hand stock.
 *   reorder_point:        optional default, in the item's base unit.
 */
export const itemInventorySettings = pgTable(
    "item_inventory_settings",
    {
        id: pk(),
        orgId: orgRef(),
        itemId: uuid("item_id").notNull(),
        reorderPoint: quantity("reorder_point"),
        allowNegativeStock: boolean("allow_negative_stock").notNull().default(false),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_item_inventory_settings_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("cascade"),
        unique("ux_item_inventory_settings_item").on(t.itemId),
        check(
            "ck_item_inventory_settings_reorder_point",
            sql`${t.reorderPoint} IS NULL OR ${t.reorderPoint} >= 0`
        ),
    ]
)

/**
 * ITEM_WAREHOUSE_SETTINGS: replenishment thresholds of an item in one warehouse.
 * All quantities are in the item's base unit and optional.
 * `org_id` is added (not in the original spec) so a composite FK can guarantee that the
 * item and the warehouse belong to the same organization.
 *
 * TODO(warehouses): the warehouses table does not exist yet. When it lands, give it
 * unique(org_id, id) and add:
 *   foreignKey({
 *     name: "fk_item_warehouse_setting_warehouse",
 *     columns: [t.orgId, t.warehouseId],
 *     foreignColumns: [warehouses.orgId, warehouses.id],
 *   }).onDelete("cascade")
 */
export const itemWarehouseSettings = pgTable(
    "item_warehouse_settings",
    {
        id: pk(),
        orgId: orgRef(),
        itemId: uuid("item_id").notNull(),
        warehouseId: uuid("warehouse_id").notNull(),
        reorderPoint: quantity("reorder_point"),
        reorderQuantity: quantity("reorder_quantity"),
        minimumStock: quantity("minimum_stock"),
        maximumStock: quantity("maximum_stock"),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_item_warehouse_setting_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("cascade"),
        unique("ux_item_warehouse_setting").on(t.itemId, t.warehouseId),
        index("ix_item_warehouse_setting_warehouse").on(t.warehouseId),
        check(
            "ck_item_warehouse_setting_non_negative",
            sql`COALESCE(${t.reorderPoint}, 0) >= 0
                AND COALESCE(${t.reorderQuantity}, 0) >= 0
                AND COALESCE(${t.minimumStock}, 0) >= 0
                AND COALESCE(${t.maximumStock}, 0) >= 0`
        ),
        check(
            "ck_item_warehouse_setting_stock_range",
            sql`${t.minimumStock} IS NULL OR ${t.maximumStock} IS NULL
                OR ${t.minimumStock} <= ${t.maximumStock}`
        ),
    ]
)

export const itemExpirySettings = pgTable(
    "item_expiry_settings",
    {
        id: pk(),
        orgId: orgRef(),
        itemId: uuid("item_id").notNull(),
        defaultShelfLifeValue: integer("default_shelf_life_value"),
        defaultShelfLifeUnit: shelfLifeUnitEnum("default_shelf_life_unit"),
        ...timestamps(),
    },
    (t) => [
        unique("ux_item_expiry_settings_item").on(t.itemId),
        foreignKey({
            name: "fk_item_expiry_settings_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("cascade"),
        check(
            "ck_item_expiry_settings_unit_and_value",
            sql`(${t.defaultShelfLifeValue} IS NULL AND ${t.defaultShelfLifeUnit} IS NULL) OR (${t.defaultShelfLifeValue} IS NOT NULL AND ${t.defaultShelfLifeUnit} IS NOT NULL)`
        ),
        check(
            "ck_item_expiry_settings_positive_value",
            sql`${t.defaultShelfLifeValue} IS NULL OR ${t.defaultShelfLifeValue} > 0`
        ),
    ]
)

/**
 * ITEM_UNIT_PRICES: optional cost and selling price of an item for ONE OTHER unit of its
 * collection (e.g. a ton of cement can be cheaper than 1000 x 1 kg). Prices are per 1 of
 * that unit, decimals in major units. The base unit's prices stay on items.cost_price and
 * items.selling_price. One row per (item, unit); at least one of the two prices is set.
 * The service guarantees the unit belongs to the item's collection and is not the base unit.
 */
export const itemUnitPrices = pgTable(
    "item_unit_prices",
    {
        id: pk(),
        orgId: orgRef(),
        itemId: uuid("item_id").notNull(),
        unitId: uuid("unit_id")
            .notNull()
            .references(() => units.id, { onDelete: "restrict" }),
        /** Purchase price per 1 of this unit, decimal in major units. */
        costPrice: quantity("cost_price"),
        /** Selling price per 1 of this unit, decimal in major units. */
        sellingPrice: quantity("selling_price"),
        ...timestamps(),
    },
    (t) => [
        foreignKey({
            name: "fk_item_unit_price_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("cascade"),
        unique("ux_item_unit_price").on(t.itemId, t.unitId),
        index("ix_item_unit_price_unit").on(t.unitId),
        check(
            "ck_item_unit_price_non_negative",
            sql`(${t.costPrice} is null or ${t.costPrice} >= 0) and (${t.sellingPrice} is null or ${t.sellingPrice} >= 0)`
        ),
        check(
            "ck_item_unit_price_any",
            sql`${t.costPrice} is not null or ${t.sellingPrice} is not null`
        ),
    ]
)

/**
 * The record of one applied unit migration (U1b, rule R-B). Append-only: it is what the item's
 * quantities meant before the migration and what they mean after, kept because document lines keep
 * their own unit and factor snapshot and the two have to be reconcilable later.
 */
export const itemUnitMigrations = pgTable(
    "item_unit_migrations",
    {
        id: pk(),
        orgId: orgRef(),
        itemId: uuid("item_id").notNull(),
        fromMode: text("from_mode").$type<ItemUnitMode>().notNull(),
        toMode: text("to_mode").$type<ItemUnitMode>().notNull(),
        fromBaseUnitId: uuid("from_base_unit_id").notNull(),
        toBaseUnitId: uuid("to_base_unit_id").notNull(),
        fromCollectionId: uuid("from_collection_id").notNull(),
        toCollectionId: uuid("to_collection_id").notNull(),
        /**
         * The preview the user confirmed, stored as it was shown: the counts, the factor and the
         * blockers that were clear. A migration that is later questioned is answered from this, not
         * from a recomputation that the current data would give a different answer for.
         */
        previewSummary: jsonb("preview_summary").$type<Record<string, unknown>>().notNull(),
        appliedBy: uuid("applied_by").references(() => users.id, { onDelete: "set null" }),
        appliedAt: timestamptz("applied_at").notNull().defaultNow(),
    },
    (t) => [
        foreignKey({
            name: "fk_item_unit_migration_item",
            columns: [t.orgId, t.itemId],
            foreignColumns: [items.orgId, items.id],
        }).onDelete("cascade"),
        index("ix_item_unit_migration_item").on(t.itemId, t.appliedAt),
        index("ix_item_unit_migration_org").on(t.orgId, t.appliedAt),
        check(
            "ck_item_unit_migration_modes",
            sql`${t.fromMode} in (${sql.raw(ITEM_UNIT_MODES.map((m) => `'${m}'`).join(", "))}) and ${t.toMode} in (${sql.raw(ITEM_UNIT_MODES.map((m) => `'${m}'`).join(", "))})`
        ),
    ]
)

export type ItemUnitMigration = typeof itemUnitMigrations.$inferSelect

export type Item = typeof items.$inferSelect
export type ItemInventorySettings = typeof itemInventorySettings.$inferSelect
export type ItemWarehouseSettings = typeof itemWarehouseSettings.$inferSelect
export type ItemExpirySettings = typeof itemExpirySettings.$inferSelect
export type NewItemExpirySettings = typeof itemExpirySettings.$inferInsert
export type ItemUnitPrice = typeof itemUnitPrices.$inferSelect
