import { and, asc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import {
  batches,
  inventoryCostLayers,
  inventoryItems,
  itemCategories,
  itemExpirySettings,
  itemInventorySettings,
  itemUnitMigrations,
  itemUnitPrices,
  items,
  taxClasses,
  unitConversions,
  unitCollectionUnits,
  units,
  warehouses,
  type DB,
  type Item,
  type ItemExpirySettings,
  type ItemInventorySettings,
  type ItemUnitMigration,
  type ItemUnitPrice,
  type Tx,
  type Unit,
} from "@avuny/db"
import type { InventoryValuationMethod, ItemUnitMode, ShelfLifeUnit } from "@avuny/contracts"
import { isForeignKeyViolation, isUniqueViolation } from "../shared/pg-errors.js"

// Index name from the items schema
const ITEM_NAME_INDEXES = ["ux_item_org_name"] as const
const ITEM_SKU_INDEXES = ["ux_item_org_sku"] as const
const ITEM_BARCODE_INDEXES = ["ux_item_org_barcode"] as const

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`)

type NewItem = typeof items.$inferInsert

/** List and picker search: name, SKU or barcode contains the text. */
const uniqueReason = (err: unknown): "name_taken" | "sku_taken" | "barcode_taken" | null => {
  if (isUniqueViolation(err, ITEM_NAME_INDEXES)) return "name_taken"
  if (isUniqueViolation(err, ITEM_SKU_INDEXES)) return "sku_taken"
  if (isUniqueViolation(err, ITEM_BARCODE_INDEXES)) return "barcode_taken"
  return null
}

const searchCondition = (search: string): SQL => {
  const pattern = `%${escapeLike(search)}%`
  return or(ilike(items.name, pattern), ilike(items.sku, pattern), ilike(items.barcode, pattern)) as SQL
}

export type ItemRow = {
  item: Item
  settings: ItemInventorySettings | null
  expirySettings: ItemExpirySettings | null
  categoryName: string
  /**
   * #1839: the item's tax class. Every field is null when the item carries none — the read is a left
   * join, so "no class" arrives as a row of nulls, not as a missing row.
   */
  taxClass?: { id: string | null; code: string | null; nameEn: string | null; nameAr: string | null } | null
  unit: Unit
  availableQuantity?: string | null
  /**
   * #992: on hand for the same scope availableQuantity is computed in, without subtracting reserved.
   * This is the quantity the dashboard counts against the reorder point, so the list compares the same
   * number and the two surfaces cannot disagree.
   */
  onHandQuantity?: string | null
  /** Prices of non-base units. Filled by findDetail only. */
  unitPrices?: { price: ItemUnitPrice; unit: Unit }[]
}
export type SaleOptionRow = {
  item: Item
  unit: Unit
  stockOnHand: string | null
  units: { unit: Unit; factor: string; sellingPrice: string | null }[]
  /** Active global conversions touching the base unit; empty for a collection item (#570). */
  globalConversions: { fromUnitId: string; toUnitId: string; factor: string; fromUnit: Unit; toUnit: Unit }[]
}
/** What the units lookup needs: the item's mode, its base unit, its collection and its global rules. */
export type ItemUnitFacts = {
  item: {
    id: string
    baseUnitId: string
    unitCollectionId: string | null
    unitMode: string
    sellingPrice: string | null
  }
  baseUnit: Unit
  collectionUnits: { unit: Unit; factor: string }[] | null
  /** Stored per-unit selling prices, the base row included when one exists (bug #995). */
  unitPrices: { unitId: string; sellingPrice: string | null }[]
  globalConversions: { fromUnitId: string; toUnitId: string; factor: string; fromUnit: Unit; toUnit: Unit }[]
}

export type ItemWriteResult =
  | { ok: true; row: Item }
  | { ok: false; reason: "name_taken" | "sku_taken" | "barcode_taken" | "not_found" }
export type ItemDeleteResult =
  | { ok: true }
  | { ok: false; reason: "has_history" | "not_found" }

export type ListItemsFilter = {
  search?: string
  categoryId?: string
  includeSubcategories: boolean
  isActive?: boolean
  /** #992: only active, tracked items whose on hand is below their own reorder point. */
  belowReorderPoint?: boolean
  warehouseId?: string
  locationId?: string
  page: number
  pageSize: number
}
export type ItemPatch = {
  name?: string
  description?: string | null
  sku?: string | null
  barcode?: string | null
  categoryId?: string
  /** #1654: the tax class this item's lines resolve through. null clears it. */
  taxClassId?: string | null
  baseUnitId?: string
  unitCollectionId?: string
  /** Only the unit migration writes this: update never changes the mode. */
  unitMode?: ItemUnitMode
  canAssembled?: boolean
  isReturnable?: boolean
  costPrice?: string | null
  sellingPrice?: string | null
  isInventoryTracked?: boolean
  isBatchTracked?: boolean
  isExpiryTracked?: boolean
  inventoryValuationMethod?: InventoryValuationMethod
  isActive?: boolean
}
export type ItemSettingsPatch = { allowNegativeStock?: boolean; reorderPoint?: string | null }
export type ItemExpirySettingsPatch = {
  defaultShelfLifeValue?: number | null
  defaultShelfLifeUnit?: ShelfLifeUnit | null
}

/** Items under `categoryId` and all of its sub-categories (recursive CTE, same as the schema docs). */
const inCategoryTree = (orgId: string, categoryId: string): SQL => sql`${items.categoryId} in (
  with recursive tree as (
    select id from item_categories where org_id = ${orgId} and id = ${categoryId}
    union all
    select c.id from item_categories c join tree t on c.parent_id = t.id and c.org_id = ${orgId}
  ) select id from tree)`

/** Pure Drizzle access for items and item_inventory_settings. */
export function createItemRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  /** items + category name + base unit + inventory settings + expiry settings (may be missing). */
  const rowQuery = (e: DB | Tx) =>
    e
      .select({
        item: items,
        settings: itemInventorySettings,
        expirySettings: itemExpirySettings,
        categoryName: itemCategories.name,
        unit: units,
        taxClass: {
          id: taxClasses.id,
          code: taxClasses.code,
          nameEn: taxClasses.nameEn,
          nameAr: taxClasses.nameAr,
        },
      })
      .from(items)
      .innerJoin(
        itemCategories,
        and(eq(itemCategories.orgId, items.orgId), eq(itemCategories.id, items.categoryId))
      )
      .innerJoin(units, eq(units.id, items.baseUnitId))
      .leftJoin(
        itemInventorySettings,
        and(eq(itemInventorySettings.orgId, items.orgId), eq(itemInventorySettings.itemId, items.id))
      )
      .leftJoin(
        itemExpirySettings,
        and(eq(itemExpirySettings.orgId, items.orgId), eq(itemExpirySettings.itemId, items.id))
      )
      // #1839: the detail page shows the class, so the read carries its name in both locales.
      .leftJoin(taxClasses, and(eq(taxClasses.orgId, items.orgId), eq(taxClasses.id, items.taxClassId)))

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    /** Serializes item writes of one organization (name checks). */
    async lockOrgItems(orgId: string, tx: Tx): Promise<void> {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`org_items:${orgId}`}, 0))`
      )
    },

    /**
     * What a unit migration would touch, counted: the item's stock balance rows and its cost layers.
     * The transaction rows and batches are counted by the transaction port, which already owns the
     * list of tables that make something a transaction.
     */
    async countUnitMigrationFootprint(
      orgId: string,
      itemId: string,
      tx?: Tx
    ): Promise<{ stockBalances: number; costLayers: number }> {
      const [balances] = await exec(tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(inventoryItems)
        .where(and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId)))
      const [layers] = await exec(tx)
        .select({ count: sql<number>`count(*)::int` })
        .from(inventoryCostLayers)
        .where(and(eq(inventoryCostLayers.orgId, orgId), eq(inventoryCostLayers.itemId, itemId)))
      return { stockBalances: balances?.count ?? 0, costLayers: layers?.count ?? 0 }
    },

    /**
     * The quantities a base-unit change rescales: every stock balance of the item, multiplied by the
     * migration factor (new base units per 1 old base unit). Rule R-C means this can only ever touch an
     * item with no transactions, so in practice it is a no-op; it runs anyway so the apply never depends
     * on that being true.
     */
    async convertInventoryQuantities(
      orgId: string,
      itemId: string,
      factor: string,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(inventoryItems)
        .set({
          onHandQty: sql`${inventoryItems.onHandQty} * ${factor}::numeric`,
          reservedQty: sql`${inventoryItems.reservedQty} * ${factor}::numeric`,
          onOrderQty: sql`${inventoryItems.onOrderQty} * ${factor}::numeric`,
          inTransitQty: sql`${inventoryItems.inTransitQty} * ${factor}::numeric`,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId)))
    },

    /** The same rescale for cost layers. Values are money and stay: the quantity moves, the layer's value does not. */
    async convertCostLayerQuantities(
      orgId: string,
      itemId: string,
      factor: string,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .update(inventoryCostLayers)
        .set({
          receivedQty: sql`${inventoryCostLayers.receivedQty} * ${factor}::numeric`,
          remainingQty: sql`${inventoryCostLayers.remainingQty} * ${factor}::numeric`,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryCostLayers.orgId, orgId), eq(inventoryCostLayers.itemId, itemId)))
    },

    /** One append-only row per applied migration. */
    async insertUnitMigration(
      values: typeof itemUnitMigrations.$inferInsert,
      tx?: Tx
    ): Promise<ItemUnitMigration> {
      const [row] = await exec(tx).insert(itemUnitMigrations).values(values).returning()
      if (!row) throw new Error("Could not insert the unit migration")
      return row
    },

    async findById(orgId: string, id: string, tx?: Tx): Promise<Item | null> {
      const [row] = await exec(tx)
        .select()
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.id, id)))
        .limit(1)
      return row ?? null
    },

    /** The units an item may be named in, with the facts the lookup rule needs (#568). */
    async findUnitFacts(orgId: string, itemId: string, tx?: Tx): Promise<ItemUnitFacts | null> {
      const [row] = await exec(tx)
        .select({ item: items, unit: units })
        .from(items)
        .innerJoin(units, eq(units.id, items.baseUnitId))
        .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
        .limit(1)
      if (!row) return null
      const collectionUnits = row.item.unitCollectionId
        ? await exec(tx)
            .select({ unit: units, factor: unitCollectionUnits.conversionFactor })
            .from(unitCollectionUnits)
            .innerJoin(units, eq(units.id, unitCollectionUnits.unitId))
            .where(eq(unitCollectionUnits.unitCollectionId, row.item.unitCollectionId))
        : null
      // A collection item never consults global rules, so the read is skipped for it. The mode
      // decides, not unitCollectionId: a single-unit item carries a hidden one-unit collection,
      // so gating on the collection id would skip the global read for every item there is.
      const fromUnits = alias(units, "from_unit")
      const toUnits = alias(units, "to_unit")
      const globalConversions = row.item.unitMode === "collection"
        ? []
        : await exec(tx)
            .select({
              fromUnitId: unitConversions.fromUnitId,
              toUnitId: unitConversions.toUnitId,
              factor: unitConversions.factor,
              fromUnit: fromUnits,
              toUnit: toUnits,
            })
            .from(unitConversions)
            .innerJoin(fromUnits, eq(fromUnits.id, unitConversions.fromUnitId))
            .innerJoin(toUnits, eq(toUnits.id, unitConversions.toUnitId))
            .where(
              and(
                eq(unitConversions.orgId, orgId),
                eq(unitConversions.isActive, true),
                or(
                  eq(unitConversions.fromUnitId, row.item.baseUnitId),
                  eq(unitConversions.toUnitId, row.item.baseUnitId)
                )
              )
            )
      const unitPrices = await exec(tx)
        .select({ unitId: itemUnitPrices.unitId, sellingPrice: itemUnitPrices.sellingPrice })
        .from(itemUnitPrices)
        .where(and(eq(itemUnitPrices.orgId, orgId), eq(itemUnitPrices.itemId, itemId)))
      return {
        item: {
          id: row.item.id,
          baseUnitId: row.item.baseUnitId,
          unitCollectionId: row.item.unitCollectionId ?? null,
          unitMode: row.item.unitMode,
          sellingPrice: row.item.sellingPrice ?? null,
        },
        baseUnit: row.unit,
        collectionUnits,
        unitPrices,
        globalConversions,
      }
    },

    async findDetail(orgId: string, id: string, tx?: Tx): Promise<ItemRow | null> {
      const [row] = await rowQuery(exec(tx))
        .where(and(eq(items.orgId, orgId), eq(items.id, id)))
        .limit(1)
      if (!row) return null
      const unitPrices = await exec(tx)
        .select({ price: itemUnitPrices, unit: units })
        .from(itemUnitPrices)
        .innerJoin(units, eq(units.id, itemUnitPrices.unitId))
        .where(and(eq(itemUnitPrices.orgId, orgId), eq(itemUnitPrices.itemId, id)))
        .orderBy(asc(units.name))
      return { ...row, unitPrices }
    },

    /** Replaces ALL per-unit prices of an item with `rows` (an empty list clears them). */
    async replaceUnitPrices(
      orgId: string,
      itemId: string,
      rows: { unitId: string; costPrice: string | null; sellingPrice: string | null }[],
      tx?: Tx
    ): Promise<void> {
      const e = exec(tx)
      await e
        .delete(itemUnitPrices)
        .where(and(eq(itemUnitPrices.orgId, orgId), eq(itemUnitPrices.itemId, itemId)))
      if (rows.length === 0) return
      await e.insert(itemUnitPrices).values(rows.map((r) => ({ orgId, itemId, ...r })))
    },

    async list(
      orgId: string,
      f: ListItemsFilter,
      tx?: Tx
    ): Promise<{ rows: ItemRow[]; total: number }> {
      const conditions: SQL[] = [eq(items.orgId, orgId)]
      if (f.search) conditions.push(searchCondition(f.search))
      if (f.categoryId)
        conditions.push(
          f.includeSubcategories
            ? inCategoryTree(orgId, f.categoryId)
            : eq(items.categoryId, f.categoryId)
        )
      if (f.isActive !== undefined) conditions.push(eq(items.isActive, f.isActive))

      const whConditions: SQL[] = [
        eq(inventoryItems.orgId, orgId),
        eq(inventoryItems.itemId, items.id),
      ]
      if (f.locationId) whConditions.push(eq(inventoryItems.locationId, f.locationId))
      if (f.warehouseId) {
        whConditions.push(eq(inventoryItems.warehouseId, f.warehouseId))
      } else {
        whConditions.push(eq(warehouses.isSystem, false))
      }

      // #992: "below reorder point" is decided here, once, with the rule the dashboard counts with
      // (active, tracked, a reorder point set, on hand strictly below it). The list filter and the
      // dashboard counter then return the same items instead of drifting apart as they did in #991.
      if (f.belowReorderPoint) {
        conditions.push(
          eq(items.isActive, true),
          eq(items.isInventoryTracked, true),
          sql`${itemInventorySettings.reorderPoint} is not null`,
          sql`coalesce((
            select sum(${inventoryItems.onHandQty})
            from ${inventoryItems}
            inner join ${warehouses} on ${warehouses.id} = ${inventoryItems.warehouseId} and ${warehouses.orgId} = ${inventoryItems.orgId}
            where ${and(...whConditions)}
          ), 0) < ${itemInventorySettings.reorderPoint}`
        )
      }
      const where = and(...conditions)

      const availableQuantitySql = sql<string | null>`
        case when ${items.isInventoryTracked} = true then
          coalesce(
            (
              select sum(${inventoryItems.onHandQty} - ${inventoryItems.reservedQty})::text
              from ${inventoryItems}
              inner join ${warehouses} on ${warehouses.id} = ${inventoryItems.warehouseId} and ${warehouses.orgId} = ${inventoryItems.orgId}
              where ${and(...whConditions)}
            ),
            '0'
          )
        else null end
      `

      // #992: on hand for the same scope, without the reserved subtraction, because the reorder point
      // is compared against stock on hand on the dashboard too.
      const onHandQuantitySql = sql<string | null>`
        case when ${items.isInventoryTracked} = true then
          coalesce(
            (
              select sum(${inventoryItems.onHandQty})::text
              from ${inventoryItems}
              inner join ${warehouses} on ${warehouses.id} = ${inventoryItems.warehouseId} and ${warehouses.orgId} = ${inventoryItems.orgId}
              where ${and(...whConditions)}
            ),
            '0'
          )
        else null end
      `

      const rows = await exec(tx)
        .select({
          item: items,
          settings: itemInventorySettings,
          expirySettings: itemExpirySettings,
          categoryName: itemCategories.name,
          unit: units,
          availableQuantity: availableQuantitySql,
          onHandQuantity: onHandQuantitySql,
        })
        .from(items)
        .innerJoin(
          itemCategories,
          and(eq(itemCategories.orgId, items.orgId), eq(itemCategories.id, items.categoryId))
        )
        .innerJoin(units, eq(units.id, items.baseUnitId))
        .leftJoin(
          itemInventorySettings,
          and(eq(itemInventorySettings.orgId, items.orgId), eq(itemInventorySettings.itemId, items.id))
        )
        .leftJoin(
          itemExpirySettings,
          and(eq(itemExpirySettings.orgId, items.orgId), eq(itemExpirySettings.itemId, items.id))
        )
        .where(where)
        .orderBy(asc(items.name), asc(items.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize)
      const [counted] = await exec(tx)
        .select({ total: sql<number>`count(*)::int` })
        .from(items)
        .leftJoin(
          itemInventorySettings,
          and(
            eq(itemInventorySettings.orgId, items.orgId),
            eq(itemInventorySettings.itemId, items.id)
          )
        )
        .where(where)
      return { rows, total: counted?.total ?? 0 }
    },

    /** Picker rows: active items only, ordered (name, id) so "continue after this row" is exact. */
    async listOptions(
      orgId: string,
      f: { search?: string; after: { name: string; id: string } | null; limit: number },
      tx?: Tx
    ): Promise<{ id: string; name: string }[]> {
      const conditions: SQL[] = [eq(items.orgId, orgId), eq(items.isActive, true)]
      if (f.search) conditions.push(searchCondition(f.search))
      if (f.after)
        conditions.push(sql`(${items.name}, ${items.id}) > (${f.after.name}::text, ${f.after.id}::uuid)`)
      return exec(tx)
        .select({ id: items.id, name: items.name })
        .from(items)
        .where(and(...conditions))
        .orderBy(asc(items.name), asc(items.id))
        .limit(f.limit)
    },

    /**
     * Rows for a sale screen: active items with their base unit, stock on hand (on hand minus reserved,
     * in the warehouse or in all physical warehouses) and the units of their collection.
     * `code` is an exact match (barcode first, then SKU case-insensitively); `search` is "contains".
     */
    async findSaleOptions(
      orgId: string,
      f: { code?: string; search?: string; warehouseId?: string; locationId?: string; limit: number },
      tx?: Tx
    ): Promise<SaleOptionRow[]> {
      const conditions: SQL[] = [eq(items.orgId, orgId), eq(items.isActive, true)]
      if (f.code !== undefined)
        conditions.push(or(eq(items.barcode, f.code), sql`lower(${items.sku}) = lower(${f.code})`) as SQL)
      else if (f.search) conditions.push(searchCondition(f.search))
      const whConditions: SQL[] = [eq(inventoryItems.orgId, items.orgId), eq(inventoryItems.itemId, items.id)]
      whConditions.push(f.warehouseId ? eq(inventoryItems.warehouseId, f.warehouseId) : eq(warehouses.isSystem, false))
      if (f.locationId) whConditions.push(eq(inventoryItems.locationId, f.locationId))
      const stockSql = sql<string | null>`
        case when ${items.isInventoryTracked} = true then
          coalesce(
            (
              select sum(${inventoryItems.onHandQty} - ${inventoryItems.reservedQty})::text
              from ${inventoryItems}
              inner join ${warehouses} on ${warehouses.id} = ${inventoryItems.warehouseId} and ${warehouses.orgId} = ${inventoryItems.orgId}
              where ${and(...whConditions)}
            ),
            '0'
          )
        else null end
      `
      const rows = await exec(tx)
        .select({ item: items, unit: units, stockOnHand: stockSql })
        .from(items)
        .innerJoin(units, eq(units.id, items.baseUnitId))
        .where(and(...conditions))
        // A barcode hit outranks a SKU hit when a code matches both.
        .orderBy(
          ...(f.code !== undefined ? [sql`coalesce(${items.barcode} = ${f.code}, false) desc`] : []),
          asc(items.name),
          asc(items.id)
        )
        .limit(f.limit)
      if (rows.length === 0) return []
      const links = await exec(tx)
        .select({
          unitCollectionId: unitCollectionUnits.unitCollectionId,
          unit: units,
          factor: unitCollectionUnits.conversionFactor,
        })
        .from(unitCollectionUnits)
        .innerJoin(units, eq(units.id, unitCollectionUnits.unitId))
        .where(inArray(unitCollectionUnits.unitCollectionId, rows.map((r) => r.item.unitCollectionId)))
      const prices = await exec(tx)
        .select({ itemId: itemUnitPrices.itemId, unitId: itemUnitPrices.unitId, sellingPrice: itemUnitPrices.sellingPrice })
        .from(itemUnitPrices)
        .where(and(eq(itemUnitPrices.orgId, orgId), inArray(itemUnitPrices.itemId, rows.map((r) => r.item.id))))
      // A single-unit item sells in its globally convertible units too (#570); a collection
      // item never consults global rules, so only single-mode base units are read for. The
      // mode decides, not unitCollectionId (a single-unit item carries a hidden collection).
      const singleBaseUnitIds = [...new Set(rows.filter((r) => r.item.unitMode !== "collection").map((r) => r.item.baseUnitId))]
      const fromUnits = alias(units, "from_unit")
      const toUnits = alias(units, "to_unit")
      const conversions = singleBaseUnitIds.length === 0
        ? []
        : await exec(tx)
            .select({
              fromUnitId: unitConversions.fromUnitId,
              toUnitId: unitConversions.toUnitId,
              factor: unitConversions.factor,
              fromUnit: fromUnits,
              toUnit: toUnits,
            })
            .from(unitConversions)
            .innerJoin(fromUnits, eq(fromUnits.id, unitConversions.fromUnitId))
            .innerJoin(toUnits, eq(toUnits.id, unitConversions.toUnitId))
            .where(
              and(
                eq(unitConversions.orgId, orgId),
                eq(unitConversions.isActive, true),
                or(
                  inArray(unitConversions.fromUnitId, singleBaseUnitIds),
                  inArray(unitConversions.toUnitId, singleBaseUnitIds)
                )
              )
            )
      return rows.map((r) => ({
        ...r,
        units: links
          .filter((l) => l.unitCollectionId === r.item.unitCollectionId)
          .map((l) => ({
            unit: l.unit,
            factor: l.factor,
            sellingPrice: prices.find((p) => p.itemId === r.item.id && p.unitId === l.unit.id)?.sellingPrice ?? null,
          })),
        globalConversions: r.item.unitMode === "collection"
          ? []
          : conversions.filter((c) => c.fromUnitId === r.item.baseUnitId || c.toUnitId === r.item.baseUnitId),
      }))
    },

    /** Case-insensitive, like ux_item_org_name. */
    async nameTaken(
      orgId: string,
      name: string,
      excludeId: string | undefined,
      tx?: Tx
    ): Promise<boolean> {
      const conditions: SQL[] = [eq(items.orgId, orgId), sql`lower(${items.name}) = lower(${name})`]
      if (excludeId) conditions.push(ne(items.id, excludeId))
      const [row] = await exec(tx)
        .select({ id: items.id })
        .from(items)
        .where(and(...conditions))
        .limit(1)
      return !!row
    },

    /** SKU is case-insensitive and trimmed, like ux_item_org_sku. Importer natural key. */
    async findBySku(orgId: string, sku: string, tx?: Tx): Promise<Item | null> {
      const [row] = await exec(tx)
        .select()
        .from(items)
        .where(and(eq(items.orgId, orgId), sql`lower(${items.sku}) = lower(${sku.trim()})`))
        .limit(1)
      return row ?? null
    },

    /** Barcode is an exact match on the trimmed value, like ux_item_org_barcode. */
    async findByBarcode(orgId: string, barcode: string, tx?: Tx): Promise<Item | null> {
      const [row] = await exec(tx)
        .select()
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.barcode, barcode.trim())))
        .limit(1)
      return row ?? null
    },

    /** Natural key lookup by name (case-insensitive, like ux_item_org_name). */
    async findByName(orgId: string, name: string, tx?: Tx): Promise<Item | null> {
      const [row] = await exec(tx)
        .select()
        .from(items)
        .where(and(eq(items.orgId, orgId), sql`lower(${items.name}) = lower(${name.trim()})`))
        .limit(1)
      return row ?? null
    },

    async skuTaken(orgId: string, sku: string, excludeId: string | undefined, tx?: Tx): Promise<boolean> {
      const conditions: SQL[] = [eq(items.orgId, orgId), sql`lower(${items.sku}) = lower(${sku})`]
      if (excludeId) conditions.push(ne(items.id, excludeId))
      const [row] = await exec(tx).select({ id: items.id }).from(items).where(and(...conditions)).limit(1)
      return !!row
    },

    async barcodeTaken(
      orgId: string,
      barcode: string,
      excludeId: string | undefined,
      tx?: Tx
    ): Promise<boolean> {
      const conditions: SQL[] = [eq(items.orgId, orgId), eq(items.barcode, barcode)]
      if (excludeId) conditions.push(ne(items.id, excludeId))
      const [row] = await exec(tx).select({ id: items.id }).from(items).where(and(...conditions)).limit(1)
      return !!row
    },

    /** True when an item in single-unit mode already owns this collection (the hidden auto collection). */
    async collectionBacksSingleItem(orgId: string, collectionId: string, tx?: Tx): Promise<boolean> {
      const [row] = await exec(tx)
        .select({ id: items.id })
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.unitCollectionId, collectionId), eq(items.unitMode, "single")))
        .limit(1)
      return !!row
    },

    async insertItem(values: NewItem, tx?: Tx): Promise<ItemWriteResult> {
      try {
        const [row] = await exec(tx).insert(items).values(values).returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        const taken = uniqueReason(err)
        if (taken) return { ok: false, reason: taken }
        throw err
      }
    },

    /** The unit pair (baseUnitId + unitCollectionId) is always written together: one composite FK. */
    async updateItem(orgId: string, id: string, patch: ItemPatch, tx?: Tx): Promise<ItemWriteResult> {
      try {
        const [row] = await exec(tx)
          .update(items)
          .set({ ...patch, updatedAt: new Date() }) // always bump, also for settings-only edits
          .where(and(eq(items.orgId, orgId), eq(items.id, id)))
          .returning()
        return row ? { ok: true, row } : { ok: false, reason: "not_found" }
      } catch (err) {
        const taken = uniqueReason(err)
        if (taken) return { ok: false, reason: taken }
        throw err
      }
    },

    /** One settings row per item: insert it, or merge the given fields into the existing one. */
    async upsertSettings(
      orgId: string,
      itemId: string,
      patch: ItemSettingsPatch,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .insert(itemInventorySettings)
        .values({ orgId, itemId, ...patch })
        .onConflictDoUpdate({
          target: itemInventorySettings.itemId,
          set: { ...patch, updatedAt: new Date() },
        })
    },

    /** Item default shelf-life configuration. */
    async upsertExpirySettings(
      orgId: string,
      itemId: string,
      patch: ItemExpirySettingsPatch,
      tx?: Tx
    ): Promise<void> {
      await exec(tx)
        .insert(itemExpirySettings)
        .values({
          orgId,
          itemId,
          defaultShelfLifeValue: patch.defaultShelfLifeValue ?? null,
          defaultShelfLifeUnit: patch.defaultShelfLifeUnit ?? null,
        })
        .onConflictDoUpdate({
          target: itemExpirySettings.itemId,
          set: {
            defaultShelfLifeValue: patch.defaultShelfLifeValue ?? null,
            defaultShelfLifeUnit: patch.defaultShelfLifeUnit ?? null,
            updatedAt: new Date(),
          },
        })
    },

    /** What the stock movement service asks when checking item policies. */
    async findStockPolicies(
      orgId: string,
      itemIds: readonly string[],
      tx?: Tx
    ): Promise<
      Map<
        string,
        {
          isActive: boolean
          tracksStock: boolean
          isBatchTracked: boolean
          isExpiryTracked: boolean
          allowNegativeStock: boolean
        }
      >
    > {
      if (itemIds.length === 0) return new Map()
      const rows = await exec(tx)
        .select({
          id: items.id,
          isActive: items.isActive,
          tracksStock: items.isInventoryTracked,
          isBatchTracked: items.isBatchTracked,
          isExpiryTracked: items.isExpiryTracked,
          allowNegativeStock: itemInventorySettings.allowNegativeStock,
        })
        .from(items)
        .leftJoin(
          itemInventorySettings,
          and(eq(itemInventorySettings.orgId, items.orgId), eq(itemInventorySettings.itemId, items.id))
        )
        .where(and(eq(items.orgId, orgId), inArray(items.id, [...itemIds])))

      return new Map(
        rows.map((r) => [
          r.id,
          {
            isActive: r.isActive,
            tracksStock: r.tracksStock,
            isBatchTracked: r.isBatchTracked,
            isExpiryTracked: r.isExpiryTracked,
            allowNegativeStock: r.allowNegativeStock ?? false,
          },
        ])
      )
    },

    async deleteItem(orgId: string, id: string, tx?: Tx): Promise<ItemDeleteResult> {
      try {
        const rows = await exec(tx)
          .delete(items)
          .where(and(eq(items.orgId, orgId), eq(items.id, id)))
          .returning({ id: items.id })
        return rows.length ? { ok: true } : { ok: false, reason: "not_found" }
      } catch (err) {
        // Future tables (stock movements, documents) will point at items with RESTRICT.
        if (isForeignKeyViolation(err)) return { ok: false, reason: "has_history" }
        throw err
      }
    },

    /**
     * Compensating rollback for failed item creation when opening stock or batch creation fails.
     * Deletes any batches created during the create flow, then deletes the item (cascading settings).
     */
    async deleteCreatedItemOnFailure(orgId: string, id: string, tx?: Tx): Promise<void> {
      try {
        await exec(tx).delete(batches).where(and(eq(batches.orgId, orgId), eq(batches.itemId, id)))
        await exec(tx).delete(items).where(and(eq(items.orgId, orgId), eq(items.id, id)))
      } catch {
        // Best effort compensation
      }
    },
  }
}

export type ItemRepository = ReturnType<typeof createItemRepository>
