import { z } from "@avuny/zod"
import {
  DEFAULT_INVENTORY_VALUATION_METHOD,
  INVENTORY_VALUATION_METHODS,
  ITEM_DESCRIPTION_MAX_LENGTH,
  ITEM_LIST_DEFAULT_PAGE_SIZE,
  ITEM_LIST_MAX_PAGE_SIZE,
  ITEM_BARCODE_MAX_LENGTH,
  ITEM_BARCODE_MIN_LENGTH,
  ITEM_NAME_MAX_LENGTH,
  ITEM_NAME_MIN_LENGTH,
  ITEM_SKU_MAX_LENGTH,
  ITEM_SKU_MIN_LENGTH,
  ITEM_SEARCH_MAX_LENGTH,
  ITEM_UNIT_MODES,
  ITEM_UNIT_PRICES_MAX,
} from "./constants.js"
import { UNIT_QUANTITY_PATTERN } from "../unit/constants.js"
import { UnitDtoSchema } from "../unit/schemas.js"
import { UnitCollectionUnitInputSchema } from "../unit-collection/schemas.js"
import { UNIT_COLLECTION_MAX_UNITS } from "../unit-collection/constants.js"
import { BATCH_DATE_REGEX, SHELF_LIFE_UNITS } from "../batch/constants.js"
import { BatchInputSchema } from "../batch/schemas.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const name = z.string().trim().min(ITEM_NAME_MIN_LENGTH).max(ITEM_NAME_MAX_LENGTH)
/** Optional item codes. Stored trimmed; barcode is text (leading zeros are kept). */
const sku = z.string().trim().min(ITEM_SKU_MIN_LENGTH).max(ITEM_SKU_MAX_LENGTH)
const barcode = z.string().trim().min(ITEM_BARCODE_MIN_LENGTH).max(ITEM_BARCODE_MAX_LENGTH)
const description = z.string().trim().max(ITEM_DESCRIPTION_MAX_LENGTH)
/** A decimal STRING in the item's base unit, e.g. "12.5" (never a float). */
const quantity = z.string().trim().regex(UNIT_QUANTITY_PATTERN, "Invalid number")
/** Query strings only carry "true" / "false". */
const queryBoolean = z.enum(["true", "false"]).transform((v) => v === "true")

export const InventoryValuationMethodSchema = z.enum(INVENTORY_VALUATION_METHODS)
export const ShelfLifeUnitSchema = z.enum(SHELF_LIFE_UNITS)

/* ---------- expiry settings & opening stock ---------- */

export const ItemExpirySettingsInputSchema = z
  .object({
    defaultShelfLifeValue: z.number().int().positive().nullish(),
    defaultShelfLifeUnit: ShelfLifeUnitSchema.nullish(),
  })
  .refine(
    (v) =>
      (v.defaultShelfLifeValue == null && v.defaultShelfLifeUnit == null) ||
      (v.defaultShelfLifeValue != null && v.defaultShelfLifeUnit != null),
    {
      message: "Shelf life value and unit must either both be provided or both be empty",
      path: ["defaultShelfLifeUnit"],
    }
  )
export type ItemExpirySettingsInput = z.infer<typeof ItemExpirySettingsInputSchema>

export const ItemExpirySettingsDtoSchema = z.object({
  defaultShelfLifeValue: z.number().int().nullable(),
  defaultShelfLifeUnit: ShelfLifeUnitSchema.nullable(),
})
export type ItemExpirySettingsDto = z.infer<typeof ItemExpirySettingsDtoSchema>

/** A date (YYYY-MM-DD) or full ISO datetime; a plain date means midnight UTC. */
const postedAtSchema = z
  .string()
  .datetime()
  .or(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
      .transform((d) => new Date(`${d}T00:00:00.000Z`).toISOString())
  )

/**
 * Optional prices of ONE non-base unit of the item's collection, per 1 of that unit
 * (e.g. a ton can cost less than 1000 x 1 kg). Base-unit prices stay in costPrice/sellingPrice.
 */
export const ItemUnitPriceInputSchema = z
  .object({
    unitId: id,
    costPrice: quantity.nullish(),
    sellingPrice: quantity.nullish(),
  })
  .refine((v) => v.costPrice != null || v.sellingPrice != null, {
    message: "Provide a cost price, a selling price or both",
    path: ["costPrice"],
  })
export type ItemUnitPriceInput = z.infer<typeof ItemUnitPriceInputSchema>

const unitPricesInput = z
  .array(ItemUnitPriceInputSchema)
  .max(ITEM_UNIT_PRICES_MAX)
  .refine((rows) => new Set(rows.map((r) => r.unitId)).size === rows.length, {
    message: "Each unit can appear only once",
  })

export const ItemUnitPriceDtoSchema = z.object({
  unit: UnitDtoSchema,
  costPrice: z.string().nullable(),
  sellingPrice: z.string().nullable(),
})
export type ItemUnitPriceDto = z.infer<typeof ItemUnitPriceDtoSchema>

export const ItemOpeningStockLineSchema = z.object({
  locationId: id,
  /** In `unitId` when given, otherwise in the item's base unit. The server stores base-unit quantities. */
  quantity,
  /** Optional unit of the item's collection that `quantity` and `cost` are entered in. Defaults to the base unit. */
  unitId: id.nullish(),
  /** Unit cost per 1 of `unitId` (per base unit when `unitId` is empty). */
  cost: quantity.nullish(),
  /** Posting date of this line. Falls back to the opening stock postedAt, then to now. */
  postedAt: postedAtSchema.nullish(),
  manufacturedOn: z.string().trim().regex(BATCH_DATE_REGEX, "Use YYYY-MM-DD").nullish(),
  batch: BatchInputSchema.nullish(),
})
export type ItemOpeningStockLine = z.infer<typeof ItemOpeningStockLineSchema>

export const ItemOpeningStockSchema = z.object({
  /** Default posting date for lines that have none of their own. */
  postedAt: postedAtSchema.optional(),
  lines: z.array(ItemOpeningStockLineSchema).min(1),
})
export type ItemOpeningStock = z.infer<typeof ItemOpeningStockSchema>

/* ---------- unit migration (U1b, rule R-B) ---------- */

/**
 * Where an item's units should end up. Exactly one of `baseUnitId` / `unitCollectionId`, the same
 * shape create uses, so a client that can create an item can describe a migration target.
 */
const unitMigrationTarget = z
  .object({
    unitMode: z.enum(ITEM_UNIT_MODES),
    baseUnitId: id.optional(),
    unitCollectionId: id.optional(),
    /**
     * Factors for units the target collection does not have yet: base units per 1 of that unit.
     * Omitted when the target is a unit or a collection that already carries its factors.
     */
    factors: z
      .array(UnitCollectionUnitInputSchema)
      .max(UNIT_COLLECTION_MAX_UNITS - 1)
      .optional(),
  })
  .refine((v) => (v.baseUnitId === undefined) !== (v.unitCollectionId === undefined), {
    message: "Provide exactly one of baseUnitId or unitCollectionId",
    path: ["baseUnitId"],
  })
  .refine(
    (v) => (v.unitMode === "single" ? v.baseUnitId !== undefined : v.unitCollectionId !== undefined),
    { message: "unitMode must match the field that is sent", path: ["unitMode"] }
  )

export const UnitMigrationPreviewInputSchema = unitMigrationTarget
export type UnitMigrationPreviewInput = z.infer<typeof UnitMigrationPreviewInputSchema>

/** One side of a migration: what the item is today and what it would become. */
export const UnitMigrationSideSchema = z.object({
  unitMode: z.enum(ITEM_UNIT_MODES),
  baseUnitId: id,
  /** Always present on the current side; null on the target side of a move to a single unit, because that collection is created by the apply. */
  unitCollectionId: id.nullable(),
})
export type UnitMigrationSide = z.infer<typeof UnitMigrationSideSchema>

/**
 * A reason the migration cannot run, and how many rows it concerns. Codes only: the screen owns the
 * prose, so a new blocker does not need a locale change to be shown.
 */
export const UnitMigrationBlockerSchema = z.object({
  code: z.enum([
    /** The base unit would change and the item has at least one transaction (rule R-C). */
    "BASE_UNIT_LOCKED",
    /** Nothing states how many new base units one old base unit is, so nothing can be converted. */
    "NO_CONVERSION_FACTOR",
  ]),
  count: z.number().int().nonnegative(),
})
export type UnitMigrationBlocker = z.infer<typeof UnitMigrationBlockerSchema>

/**
 * What the migration would do. Writes nothing, so it can be run as often as the user likes; the
 * token is what makes the apply safe against a preview the data has since moved past.
 */
export const UnitMigrationPreviewSchema = z.object({
  from: UnitMigrationSideSchema,
  to: UnitMigrationSideSchema,
  /** New base units per 1 old base unit, as a decimal string. "1" when the base unit is unchanged. */
  factor: z.string(),
  affected: z.object({
    stockBalances: z.number().int().nonnegative(),
    costLayers: z.number().int().nonnegative(),
    batches: z.number().int().nonnegative(),
    /** Every other transaction row: document lines in any status, posted movements, adjustments, transfers, assembly rows, BOM lines. */
    transactionRows: z.number().int().nonnegative(),
  }),
  /**
   * Per-unit prices by what happens to them. A row is money per 1 of its own unit, which the base unit
   * does not change, so a surviving row keeps its value: there is no arithmetic on these rows. A row is
   * cleared when the target does not have its unit, and when its unit is the new base unit, because a
   * per-unit price may never name the base.
   */
  unitPrices: z.object({
    kept: z.array(id),
    cleared: z.array(id),
  }),
  /**
   * The item's base prices after the migration, per 1 base unit (null when the item has none). A base
   * unit change converts them, because the value of the same physical quantity does not change:
   * `qty_old * price_old = qty_new * price_new` with `qty_new = qty_old * factor`, so
   * `price_new = price_old / factor`.
   */
  basePrices: z.object({
    costPrice: z.string().nullable(),
    sellingPrice: z.string().nullable(),
  }),
  blockers: z.array(UnitMigrationBlockerSchema),
  /** Opaque to the client; the apply sends it back. */
  previewToken: z.string().min(1),
  expiresAt: timestamp,
})
export type UnitMigrationPreview = z.infer<typeof UnitMigrationPreviewSchema>

/** The preview, plus the two things that make it an instruction rather than a look. */
export const UnitMigrationApplySchema = z.intersection(
  unitMigrationTarget,
  z.object({
    previewToken: z.string().min(1),
    confirm: z.literal(true),
  })
)
export type UnitMigrationApply = z.infer<typeof UnitMigrationApplySchema>

/** What the apply did: the audit row, the sides it moved between, and the prices it left behind. */
export const UnitMigrationResultSchema = z.object({
  id,
  itemId: id,
  from: UnitMigrationSideSchema,
  to: UnitMigrationSideSchema,
  factor: z.string(),
  affected: UnitMigrationPreviewSchema.shape.affected,
  basePrices: UnitMigrationPreviewSchema.shape.basePrices,
  appliedAt: timestamp,
})
export type UnitMigrationResult = z.infer<typeof UnitMigrationResultSchema>

/* ---------- input ---------- */

export const CreateItemSchema = z
  .object({
    name,
    description: description.nullish(),
    /** Unique per organization, case-insensitive. */
    sku: sku.nullish(),
    /** Unique per organization, exact match. One barcode per item. */
    barcode: barcode.nullish(),
    categoryId: id,
    /**
     * The tax class this item's sales lines resolve through (#1654). Null or
     * omitted means no class: the line then falls to the category's class, then
     * to the organization's default rule, as classification.ts records.
     */
    taxClassId: id.nullish(),
    /**
     * Provide EXACTLY ONE of the two:
     *  - baseUnitId: the service creates a collection holding just this unit;
     *  - unitCollectionId: reuse an existing collection (its base unit becomes the item's).
     */
    baseUnitId: id.optional(),
    unitCollectionId: id.optional(),
    /**
     * Optional. Derived from which unit field is sent. When sent it must match: "single" needs
     * baseUnitId, "collection" needs unitCollectionId.
     */
    unitMode: z.enum(ITEM_UNIT_MODES).optional(),
    canAssembled: z.boolean().default(false),
    isReturnable: z.boolean().default(true),
    isInventoryTracked: z.boolean().default(true),
    /**
     * Optional, and the stored value always follows inventory tracking: batches are on for a stocked
     * item. Leave it out. Sending `false` for a stocked item is refused (#824), which is why this has
     * no default: a default would make every request look like it asked for a non-batch item.
     */
    isBatchTracked: z.boolean().optional(),
    isExpiryTracked: z.boolean().default(false),
    expirySettings: ItemExpirySettingsInputSchema.nullish(),
    openingStock: ItemOpeningStockSchema.optional(),
    inventoryValuationMethod: InventoryValuationMethodSchema.default(
      DEFAULT_INVENTORY_VALUATION_METHOD
    ),
    allowNegativeStock: z.boolean().default(false),
    reorderPoint: quantity.nullish(),
    /** Default prices per base unit, decimals in major units. */
    costPrice: quantity.nullish(),
    sellingPrice: quantity.nullish(),
    /** Optional per-unit prices for non-base units of the collection. */
    unitPrices: unitPricesInput.optional(),
  })
  .refine((v) => (v.baseUnitId === undefined) !== (v.unitCollectionId === undefined), {
    message: "Provide exactly one of baseUnitId or unitCollectionId",
    path: ["baseUnitId"],
  })
  .refine(
    (v) =>
      v.unitMode === undefined ||
      (v.unitMode === "single" ? v.baseUnitId !== undefined : v.unitCollectionId !== undefined),
    {
      message: "unitMode single needs baseUnitId and unitMode collection needs unitCollectionId",
      path: ["unitMode"],
    }
  )
  .refine((v) => !v.isExpiryTracked || (v.isInventoryTracked && v.isBatchTracked), {
    message: "Expiry tracking requires both inventory tracking and batch tracking",
    path: ["isExpiryTracked"],
  })
export type CreateItemInput = z.infer<typeof CreateItemSchema>

export const UpdateItemSchema = z
  .object({
    name: name.optional(),
    description: description.nullable().optional(),
    /** null clears the value. */
    sku: sku.nullable().optional(),
    barcode: barcode.nullable().optional(),
    categoryId: id.optional(),
    /** null clears the item's tax class (#1654). */
    taxClassId: id.nullable().optional(),
    /** Unit fields never change on update (mode, base unit, collection are locked). Sending a different value is rejected. */
    baseUnitId: id.optional(),
    unitCollectionId: id.optional(),
    canAssembled: z.boolean().optional(),
    isReturnable: z.boolean().optional(),
    /** Locked once the item has stock movements. */
    isInventoryTracked: z.boolean().optional(),
    /** Locked once the item has stock movements. */
    isBatchTracked: z.boolean().optional(),
    /** Locked once the item has stock movements. */
    isExpiryTracked: z.boolean().optional(),
    expirySettings: ItemExpirySettingsInputSchema.nullish(),
    /** Locked once the item has stock movements. */
    inventoryValuationMethod: InventoryValuationMethodSchema.optional(),
    isActive: z.boolean().optional(),
    allowNegativeStock: z.boolean().optional(),
    reorderPoint: quantity.nullable().optional(),
    costPrice: quantity.nullable().optional(),
    sellingPrice: quantity.nullable().optional(),
    /** When provided, REPLACES the item's per-unit prices (send [] to clear them). */
    unitPrices: unitPricesInput.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Provide at least one field to update",
  })
  .refine((v) => v.baseUnitId === undefined || v.unitCollectionId === undefined, {
    message: "Provide at most one of baseUnitId or unitCollectionId",
    path: ["baseUnitId"],
  })
export type UpdateItemInput = z.infer<typeof UpdateItemSchema>

/* ---------- DTOs ---------- */

export const ItemDtoSchema = z.object({
  id,
  orgId: id,
  name: z.string(),
  description: z.string().nullable(),
  sku: z.string().nullable(),
  barcode: z.string().nullable(),
  categoryId: id,
  categoryName: z.string(),
  /** The item's own tax class, or null when it has none (#1654). */
  taxClassId: id.nullable(),
  /**
   * #1839: the class behind `taxClassId`, so the detail page can show the classification a user set
   * without a second request. Null when the item carries none, which the page renders as "Not set".
   */
  taxClass: z
    .object({ id, code: z.string(), nameEn: z.string(), nameAr: z.string() })
    .nullable(),
  baseUnit: UnitDtoSchema,
  unitCollectionId: id,
  /** Chosen at create, never changes (U0). */
  unitMode: z.enum(ITEM_UNIT_MODES),
  canAssembled: z.boolean(),
  isReturnable: z.boolean(),
  isInventoryTracked: z.boolean(),
  isBatchTracked: z.boolean(),
  isExpiryTracked: z.boolean(),
  expirySettings: ItemExpirySettingsDtoSchema.nullable().optional(),
  inventoryValuationMethod: InventoryValuationMethodSchema,
  isActive: z.boolean(),
  allowNegativeStock: z.boolean(),
  reorderPoint: z.string().nullable(),
  costPrice: z.string().nullable(),
  sellingPrice: z.string().nullable(),
  /** Prices of non-base units (per 1 of that unit). Empty when none are set. */
  unitPrices: z.array(ItemUnitPriceDtoSchema),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type ItemDto = z.infer<typeof ItemDtoSchema>

/* ---------- the units a document line may name for an item (U2, #568) ---------- */

/** Where a unit's factor came from. Collection beats global when both would answer (#568). */
export const ItemUnitSourceSchema = z.enum(["base", "collection", "global"])
export type ItemUnitSource = z.infer<typeof ItemUnitSourceSchema>

/**
 * One unit a document line may use for this item, with the provenance of its factor.
 *
 * `derivedFrom` names the pair the factor was computed from, so a line that snapshots this entry
 * can still answer "why is this 12 and not 14" after a global conversion is edited months later.
 * `inverse` is true when the stored rule ran the other way (1 unit = 1/factor of the other unit).
 */
export const ItemUnitSchema = z.object({
  unitId: id,
  name: z.string(),
  symbol: z.string(),
  /** How many base units one of this unit equals, a decimal string. */
  factor: z.string(),
  isBase: z.boolean(),
  source: ItemUnitSourceSchema,
  derivedFrom: z.object({ fromUnitId: id, toUnitId: id }).nullable(),
  inverse: z.boolean(),
  /**
   * Default selling price per 1 of this unit, a decimal string in major units, editable on the
   * line (#568). A global entry carries base price x factor, computed by the lookup; the base
   * entry carries the item's base price and a collection entry its stored per-unit price, each
   * null when none is set. Null on a global entry means the item has no base price to scale.
   */
  sellingPrice: z.string().nullable(),
})
export type ItemUnit = z.infer<typeof ItemUnitSchema>

export const ItemUnitsResponseSchema = z.object({
  itemId: id,
  /** The base unit first, then the units a line may name. Empty is impossible: the base unit is always there. */
  units: z.array(ItemUnitSchema),
})
export type ItemUnitsResponse = z.infer<typeof ItemUnitsResponseSchema>

/* ---------- sale item options and exact code lookup (POS omni field) ---------- */

/**
 * One unit an item can be sold in: the base unit (factor 1), then the other units of its
 * collection — or, for a single-unit item, the units a global conversion connects to the base
 * unit (#570). `source` carries the provenance so the till can mark a global entry
 * "via global rule", the same vocabulary as the #568 item-units lookup.
 */
export const ItemSaleUnitSchema = z.object({
  unitId: id,
  name: z.string(),
  symbol: z.string(),
  /** How many base units one of this unit equals, a decimal string. */
  factor: z.string(),
  isBase: z.boolean(),
  source: ItemUnitSourceSchema,
  /**
   * Selling price per 1 of this unit. A collection entry carries its stored per-unit price; a
   * global entry carries base price x factor, computed by the lookup (#570); the cart price
   * itself is read-only at the till (price lockdown #801). For the base unit it carries the item price's fallback to a stored base row
   * (bug #995), else null; see the item.
   */
  sellingPrice: z.string().nullable(),
})
export type ItemSaleUnit = z.infer<typeof ItemSaleUnitSchema>

/** What a sale screen needs to show and add an item in one go. */
export const ItemSaleOptionSchema = z.object({
  id,
  name: z.string(),
  sku: z.string().nullable(),
  barcode: z.string().nullable(),
  /** Default selling price per base unit, a decimal string in major units. */
  sellingPrice: z.string().nullable(),
  baseUnit: UnitDtoSchema,
  /** On hand minus reserved in the chosen warehouse (all physical warehouses when none is chosen). Null when the item is not inventory tracked. */
  stockOnHand: z.string().nullable(),
  isInventoryTracked: z.boolean(),
  /** Base unit first, then the collection units — or the global units of a single-unit item. */
  units: z.array(ItemSaleUnitSchema),
})
export type ItemSaleOption = z.infer<typeof ItemSaleOptionSchema>

export const ITEM_LOOKUP_CODE_MAX_LENGTH = ITEM_BARCODE_MAX_LENGTH

/** Exact lookup of ONE item by barcode or SKU. */
export const ItemLookupQuerySchema = z.object({
  code: z.string().trim().min(1).max(ITEM_LOOKUP_CODE_MAX_LENGTH),
  warehouseId: id.optional(),
  /** Count stock at this one location only (wins over the warehouse). */
  locationId: id.optional(),
})
export type ItemLookupQuery = z.infer<typeof ItemLookupQuerySchema>

/** The item whose barcode (checked first) or SKU equals the code, or null. */
export const ItemLookupResponseSchema = ItemSaleOptionSchema.nullable()

export const ItemSaleOptionsQuerySchema = z.object({
  search: z.string().trim().max(ITEM_SEARCH_MAX_LENGTH).optional(),
  warehouseId: id.optional(),
  /** Count stock at this one location only (wins over the warehouse). */
  locationId: id.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})
export type ItemSaleOptionsQuery = z.infer<typeof ItemSaleOptionsQuerySchema>

export const ItemSaleOptionsResponseSchema = z.object({ items: z.array(ItemSaleOptionSchema) })

export const ItemListItemDtoSchema = z.object({
  id,
  name: z.string(),
  sku: z.string().nullable(),
  barcode: z.string().nullable(),
  categoryId: id,
  categoryName: z.string(),
  baseUnit: UnitDtoSchema,
  isInventoryTracked: z.boolean(),
  isBatchTracked: z.boolean(),
  isExpiryTracked: z.boolean(),
  isActive: z.boolean(),
  availableQuantity: z.string().nullable().optional(),
  /** The item's own organization wide reorder point, decimal string, or null when it has none. */
  reorderPoint: z.string().nullable().optional(),
  /**
   * On hand is below the item's own reorder point (#992). Decided on the server from the same
   * comparison the dashboard counts with, so the list filter and the dashboard counter cannot
   * disagree the way they did in #991: active and inventory tracked only, on hand summed over the
   * real warehouses, and strictly below the reorder point.
   */
  isBelowReorderPoint: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type ItemListItemDto = z.infer<typeof ItemListItemDtoSchema>

/* ---------- list ---------- */

export const ItemOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(ITEM_LIST_MAX_PAGE_SIZE)
    .default(ITEM_LIST_DEFAULT_PAGE_SIZE),
  search: z.string().trim().max(ITEM_SEARCH_MAX_LENGTH).optional(),
  categoryId: id.optional(),
  /** With categoryId: also match items in its sub-categories. Defaults to true. */
  includeSubcategories: queryBoolean.optional().transform((v) => v ?? true),
  isActive: queryBoolean.optional(),
  /** Only the active, tracked items whose on hand is below their own reorder point (#992). */
  belowReorderPoint: queryBoolean.optional(),
  warehouseId: id.optional(),
  locationId: id.optional(),
})
export type ItemOffsetListQuery = z.infer<typeof ItemOffsetListQuerySchema>

export const ItemOffsetListResponseSchema = z.object({
  items: z.array(ItemListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ItemOffsetListResponse = z.infer<typeof ItemOffsetListResponseSchema>

/** Cursor of the item picker (GET .../item-options): last name + id of the page. */
export const itemOptionCursorSchema = z.object({ name: z.string(), id })
export type ItemOptionCursor = z.infer<typeof itemOptionCursorSchema>

export const DeleteItemResponseSchema = z.object({ id })
export type DeleteItemResponse = z.infer<typeof DeleteItemResponseSchema>
