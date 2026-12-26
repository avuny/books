import {
  ITEM_AUDIT_EVENTS,
  baseUnitSellingPrice,
  UNIT_BASE_CONVERSION_FACTOR,
  itemOptionCursorSchema,
  type CreateItemInput,
  type ItemDto,
  type ItemLookupQuery,
  type ItemOffsetListQuery,
  type ItemOffsetListResponse,
  type ItemSaleOption,
  type ItemSaleOptionsQuery,
  type ItemUnitsResponse,
  type OptionListQuery,
  type OptionListResponse,
  type PermissionKey,
  type UpdateItemInput,
} from "@avuny/contracts"
import type { Tx } from "@avuny/db"
import { decodeCursor, fail, ok, toCursorPage, type Result } from "@avuny/utils"
import { createFailureKit, type Failure } from "../shared/service-helpers.js"
import type { RuleViolation } from "../shared/rules.js"
import { ItemErrorCode, type ItemErrorCode as Code } from "./item.errors.js"
import { toItemDto, toItemListItemDto, toItemSaleOption } from "./item.mapper.js"
import {
  checkOpeningStock,
  normalizeOpeningStock,
  type NormalizedOpeningLine,
} from "./item-opening-stock.rules.js"
import { postOpeningStock } from "./item-opening-stock.js"
import { checkExistingOpeningRow, existingOpeningSourceId, type ExistingOpeningRow } from "./existing-opening-stock.rules.js"
import { config } from "../../index.js"
import { isModuleEnabled } from "../../module-gate.js"
import { buildItemUnits } from "./item-units.rules.js"
import { itemRules, type UnitSource } from "./item.rules.js"
import { DummyItemActivityLog, DummyPermissionChecker, DummyStockHistory } from "./testing.js"
import type { ItemServiceDeps } from "./item.types.js"

export { DummyItemActivityLog, DummyPermissionChecker, DummyStockHistory }

const Err = ItemErrorCode
const { failure, fromViolation, isFailure, toFail, failWith, abort, abortable } =
  createFailureKit<Code>()

const MSG = {
  notFound: "Item not found",
  forbidden: "You do not have access to this item",
  nameTaken: "An item with this name already exists",
  skuExists: "An item with this SKU already exists",
  barcodeExists: "An item with this barcode already exists",
  unitRequired: "Provide a base unit or a unit collection",
  collectionInvalid: "The selected unit collection does not exist",
  collectionSingleItem:
    "That unit collection belongs to a single-unit item. Pick the item's unit instead",
  unitPriceInvalid: "Unit prices can only be set for other units of the item's unit collection",
} as const

type ResolvedUnit = { baseUnitId: string; unitCollectionId: string }

/**
 * The service ORCHESTRATES: it takes the organization lock, loads rows through the
 * repositories, asks the pure `rules` (item.rules.ts) what is allowed, then writes.
 * Authorization is enforced at the route with requirePermission(...).
 *
 * Transaction discipline: a `failure(...)` returned from a transaction body COMMITS what
 * was already written, so every check runs before the first write. A failure that can
 * only be found after a write uses `abort(...)`, which rolls the transaction back.
 */
export function createItemService(deps: ItemServiceDeps) {
  const repo = deps.repository
  const permissions = deps.permissions ?? new DummyPermissionChecker()
  const unitRepo = deps.unitRepository
  const categoryRepo = deps.categoryRepository
  const taxClassRepo = deps.taxClassRepository

  /**
   * #1654: a tax class named on the way in must belong to this organization.
   * Mirrors the category check, so a bad id answers with a named code instead of
   * failing the foreign key. No repository means a caller that never sets a
   * class (the tests that predate it), so nothing is rejected there.
   */
  const checkTaxClass = async (orgId: string, taxClassId: string | null | undefined) => {
    if (!taxClassId || !taxClassRepo) return null
    const result = rules.requireTaxClass(await taxClassRepo.findClass(orgId, taxClassId))
    return result.ok ? null : result
  }
  const stock = deps.stockHistory ?? new DummyStockHistory()
  const bomUsage = deps.bomUsage
  const hasAnyTransaction = (orgId: string, itemId: string, tx?: Tx) =>
    stock.hasAnyTransaction ? stock.hasAnyTransaction(orgId, itemId, tx) : stock.hasMovements(orgId, itemId)
  const activityLog = deps.activityLog ?? new DummyItemActivityLog()
  const rules = deps.rules ?? itemRules
  // `API_MODULE_GATE=off` means the deployment does not gate modules at all (test and e2e servers run
  // that way), so every module counts as on. The other module dependencies read the same switch.
  const batchModuleEnabled =
    deps.batchModuleEnabled ??
    ((orgId: string) =>
      config.API_MODULE_GATE === "off" ? true : isModuleEnabled(orgId, "inventory_advanced"))

  const can = (
    actorId: string,
    action: PermissionKey | readonly [PermissionKey, ...PermissionKey[]],
    orgId: string
  ) => permissions.check({ userId: actorId }, action, { orgId })

  const forbidden = () => fail({ error: Err.ITEM_FORBIDDEN, msg: MSG.forbidden })

  /** Turns "which unit" into a (base unit, collection) pair, creating the collection if needed. */
  async function resolveUnit(
    orgId: string,
    source: UnitSource,
    tx: Tx
  ): Promise<Failure<Code> | ResolvedUnit> {
    if (source.kind === "collection") {
      const collection = await unitRepo.findCollection(orgId, source.collectionId, tx)
      if (!collection) return failure(Err.ITEM_UNIT_COLLECTION_INVALID, MSG.collectionInvalid)
      return { baseUnitId: collection.baseUnitId, unitCollectionId: collection.id }
    }

    const [found] = await unitRepo.findUnitsByIds([source.baseUnitId], tx)
    const checked = rules.requireBaseUnit(found)
    if (!checked.ok) return fromViolation(checked.violation)

    // The collection of a single-unit item is created together with it (see the unit schema docs).
    const collection = await unitRepo.insertCollection(
      { orgId, baseUnitId: checked.value.id, name: rules.autoCollectionName(checked.value) },
      tx
    )
    await unitRepo.insertCollectionUnits(
      collection.id,
      [{ unitId: checked.value.id, conversionFactor: UNIT_BASE_CONVERSION_FACTOR }],
      tx
    )
    return { baseUnitId: checked.value.id, unitCollectionId: collection.id }
  }

  /** Maps a repository write refusal to its public error. */
  function writeFailure(reason: "name_taken" | "sku_taken" | "barcode_taken" | "not_found") {
    switch (reason) {
      case "name_taken":
        return failure(Err.ITEM_NAME_TAKEN, MSG.nameTaken)
      case "sku_taken":
        return failure(Err.ITEM_SKU_EXISTS, MSG.skuExists)
      case "barcode_taken":
        return failure(Err.ITEM_BARCODE_EXISTS, MSG.barcodeExists)
      default:
        return failure(Err.ITEM_NOT_FOUND, MSG.notFound)
    }
  }

  /** Conversion factors (unit id -> factor to the base unit) of a unit collection. */
  async function loadFactors(collectionId: string, tx: Tx): Promise<Map<string, string>> {
    const rows = await unitRepo.listCollectionUnits(collectionId, tx)
    return new Map(rows.map((r) => [r.link.unitId, r.link.conversionFactor]))
  }

  /** Per-unit prices may only name OTHER units of the item's collection (never the base unit). */
  function checkUnitPrices(
    prices: NonNullable<CreateItemInput["unitPrices"]>,
    baseUnitId: string,
    factors: ReadonlyMap<string, string>
  ): Failure<Code> | null {
    for (const row of prices) {
      if (row.unitId === baseUnitId || !factors.has(row.unitId))
        return failure(Err.ITEM_UNIT_PRICE_UNIT_INVALID, MSG.unitPriceInvalid)
    }
    return null
  }

  const toUnitPriceRows = (prices: NonNullable<CreateItemInput["unitPrices"]>) =>
    prices.map((p) => ({
      unitId: p.unitId,
      costPrice: p.costPrice ?? null,
      sellingPrice: p.sellingPrice ?? null,
    }))

  const loadDetail = async (orgId: string, id: string) => {
    const row = await repo.findDetail(orgId, id)
    return row ? toItemDto(row) : null
  }

  return {
    /**
     * The units a document line may name for this item, with the provenance of each factor (#568).
     * Read-only: nothing here decides what a line stores, the document services do.
     */
    async units(
      orgId: string,
      itemId: string,
      actorId?: string
    ): Promise<Result<ItemUnitsResponse, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const facts = await repo.findUnitFacts(orgId, itemId)
      if (!facts) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.notFound })
      return ok({
        data: {
          itemId,
          units: buildItemUnits({
            baseUnit: facts.baseUnit,
            // One base-price rule everywhere (bug #995): the item column wins, a stored
            // base row in item_unit_prices is the fallback.
            baseSellingPrice: baseUnitSellingPrice(
              facts.item.sellingPrice,
              facts.unitPrices.find((p) => p.unitId === facts.item.baseUnitId)?.sellingPrice
            ),
            unitMode: facts.item.unitMode as "single" | "collection",
            collectionUnits: facts.collectionUnits?.map((row) => ({
              ...row,
              sellingPrice: facts.unitPrices.find((p) => p.unitId === row.unit.id)?.sellingPrice ?? null,
            })) ?? null,
            globalConversions: facts.globalConversions,
          }),
        },
      })
    },

    async list(
      orgId: string,
      query: ItemOffsetListQuery,
      actorId?: string
    ): Promise<Result<ItemOffsetListResponse, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, {
        search: query.search || undefined,
        categoryId: query.categoryId,
        includeSubcategories: query.includeSubcategories,
        isActive: query.isActive,
        belowReorderPoint: query.belowReorderPoint,
        warehouseId: query.warehouseId,
        locationId: query.locationId,
        page: query.page,
        pageSize: query.pageSize,
      })
      return ok({
        data: {
          items: rows.map(toItemListItemDto),
          page: query.page,
          pageSize: query.pageSize,
          total,
        },
        msg: "Items retrieved successfully",
      })
    },

    async listOptions(
      orgId: string,
      query: OptionListQuery,
      actorId?: string
    ): Promise<Result<OptionListResponse, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const rows = await repo.listOptions(orgId, {
        search: query.search,
        after: decodeCursor(query.cursor, itemOptionCursorSchema),
        limit: query.limit + 1,
      })
      const page = toCursorPage(rows, query.limit, (row) => ({ name: row.name, id: row.id }))
      return ok({
        data: {
          items: page.items.map((r) => ({ id: r.id, name: r.name })),
          nextCursor: page.nextCursor,
        },
        msg: "Item options retrieved successfully",
      })
    },

    /** Exact lookup of one item by barcode (first) or SKU: one call per scan. Null when nothing matches. */
    async lookupByCode(
      orgId: string,
      query: ItemLookupQuery,
      actorId?: string
    ): Promise<Result<ItemSaleOption | null, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const [row] = await repo.findSaleOptions(orgId, {
        code: query.code,
        warehouseId: query.warehouseId,
        locationId: query.locationId,
        limit: 1,
      })
      return ok({ data: row ? toItemSaleOption(row) : null, msg: "Item lookup done" })
    },

    /** Picker rows for a sale screen: name, SKU, price, stock on hand and the item's units. */
    async searchSaleOptions(
      orgId: string,
      query: ItemSaleOptionsQuery,
      actorId?: string
    ): Promise<Result<{ items: ItemSaleOption[] }, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const rows = await repo.findSaleOptions(orgId, {
        search: query.search || undefined,
        warehouseId: query.warehouseId,
        locationId: query.locationId,
        limit: query.limit,
      })
      return ok({ data: { items: rows.map(toItemSaleOption) }, msg: "Item options retrieved" })
    },

    async getById(orgId: string, id: string, actorId?: string): Promise<Result<ItemDto, Code>> {
      if (actorId && !(await can(actorId, "read:item", orgId))) return forbidden()
      const dto = await loadDetail(orgId, id)
      if (!dto) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.notFound })
      return ok({ data: dto, msg: "Item retrieved" })
    },

    async create(
      actorId: string,
      orgId: string,
      input: CreateItemInput,
      outerTx?: Tx
    ): Promise<Result<ItemDto, Code>> {
      if (!(await can(actorId, "create:item", orgId))) return forbidden()
      // Advanced Inventory decides whether the batch flag is a choice (#824), so the tracking rule is
      // asked about the flags the item will actually have, not the raw request.
      const batchModuleOn = await batchModuleEnabled(orgId)
      // Asking for batches on a non-stocked item is a contradiction in either module state, and it is
      // refused before any query runs rather than being dropped by the effective flags.
      if (input.isBatchTracked === true && !(input.isInventoryTracked ?? false))
        return fail({ error: Err.ITEM_BATCH_REQUIRES_TRACKING, msg: "Batch tracking requires inventory tracking" })
      const tracking = rules.effectiveTracking(
        { isInventoryTracked: false, isBatchTracked: false, isExpiryTracked: false },
        input,
        { batchModuleOn }
      )
      const trackingViolation = rules.checkTracking(tracking)
      if (trackingViolation) return failWith(trackingViolation)
      const openingStockViolation = checkOpeningStock(input)
      if (openingStockViolation)
        return fail({ error: openingStockViolation.error, msg: openingStockViolation.msg })
      const source = rules.selectUnitSource(input)
      if (!source) return fail({ error: Err.ITEM_UNIT_INVALID, msg: MSG.unitRequired })
      const unitMode = rules.modeOfSource(source)
      if (input.unitMode !== undefined && input.unitMode !== unitMode)
        return fail({ error: Err.ITEM_UNIT_INVALID, msg: MSG.unitRequired })

      const executeTx = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> =>
        outerTx ? fn(outerTx) : repo.transaction(fn)

      const outcome = await abortable(() =>
        executeTx(async (tx) => {
          await repo.lockOrgItems(orgId, tx)

          // checks first (reads only) ...
          const category = rules.requireCategory(await categoryRepo.findById(orgId, input.categoryId, tx))
          if (!category.ok) return fromViolation(category.violation)
          const badTaxClass = await checkTaxClass(orgId, input.taxClassId)
          if (badTaxClass) return fromViolation(badTaxClass.violation)
          if (await repo.nameTaken(orgId, input.name, undefined, tx))
            return failure(Err.ITEM_NAME_TAKEN, MSG.nameTaken)
          if (input.sku && (await repo.skuTaken(orgId, input.sku, undefined, tx)))
            return failure(Err.ITEM_SKU_EXISTS, MSG.skuExists)
          if (input.barcode && (await repo.barcodeTaken(orgId, input.barcode, undefined, tx)))
            return failure(Err.ITEM_BARCODE_EXISTS, MSG.barcodeExists)

          // Units other than the base unit exist only in an existing collection (a new single-unit
          // collection holds just its base unit). Read them before anything is written.
          let baseUnitId: string | null = source.kind === "base" ? source.baseUnitId : null
          let factors = new Map<string, string>()
          const needsFactors =
            (input.unitPrices?.length ?? 0) > 0 ||
            (input.openingStock?.lines.some((l) => l.unitId) ?? false)
          if (source.kind === "collection") {
            // The hidden one-unit collection of a single-unit item is never a user choice.
            if (await repo.collectionBacksSingleItem(orgId, source.collectionId, tx))
              // It exists; it is simply not a legal choice. Saying "does not exist" about a
              // collection the user can see is what #1843 reported.
              return failure(Err.ITEM_UNIT_COLLECTION_SINGLE_ITEM, MSG.collectionSingleItem)
            const collection = await unitRepo.findCollection(orgId, source.collectionId, tx)
            if (collection) {
              baseUnitId = collection.baseUnitId
              if (needsFactors) factors = await loadFactors(collection.id, tx)
            }
          }
          if (baseUnitId && input.unitPrices?.length) {
            const bad = checkUnitPrices(input.unitPrices, baseUnitId, factors)
            if (bad) return bad
          }
          let openingLines: NormalizedOpeningLine[] | null = null
          if (input.openingStock) {
            // The same currency the posting resolves, so the value and the journal cannot disagree (#2094).
            const currency = (deps.openingStock?.findOrgCurrency ? await deps.openingStock.findOrgCurrency(orgId, tx) : null) ?? "USD"
            const normalized = normalizeOpeningStock(
              input.openingStock,
              { baseUnitId: baseUnitId ?? "", factors },
              new Date().toISOString(),
              currency
            )
            if (!normalized.ok) return failure(normalized.violation.error, normalized.violation.msg)
            openingLines = normalized.lines
          }

          // With Advanced Inventory on, a request may not ask for a batch flag the rule overrides (#824).
          const requestedBatch = rules.checkRequestedBatchFlag(input, tracking, { batchModuleOn })
          if (requestedBatch) return fromViolation(requestedBatch)

          const unit = await resolveUnit(orgId, source, tx)
          if (isFailure(unit)) return unit

          // ... then writes
          const res = await repo.insertItem(
            {
              orgId,
              name: input.name,
              description: input.description ?? null,
              sku: input.sku ?? null,
              barcode: input.barcode ?? null,
              categoryId: input.categoryId,
              taxClassId: input.taxClassId ?? null,
              baseUnitId: unit.baseUnitId,
              unitCollectionId: unit.unitCollectionId,
              unitMode,
              canAssembled: input.canAssembled,
              isReturnable: input.isReturnable,
              isInventoryTracked: tracking.isInventoryTracked,
              isBatchTracked: tracking.isBatchTracked,
              isExpiryTracked: tracking.isExpiryTracked,
              inventoryValuationMethod: input.inventoryValuationMethod,
              costPrice: input.costPrice ?? null,
              sellingPrice: input.sellingPrice ?? null,
            },
            tx
          )
          if (!res.ok) return abort(writeFailure(res.reason))
          await repo.upsertSettings(
            orgId,
            res.row.id,
            { allowNegativeStock: input.allowNegativeStock, reorderPoint: input.reorderPoint ?? null },
            tx
          )
          if (input.unitPrices?.length)
            await repo.replaceUnitPrices(orgId, res.row.id, toUnitPriceRows(input.unitPrices), tx)
          if (input.expirySettings) {
            await repo.upsertExpirySettings(
              orgId,
              res.row.id,
              {
                defaultShelfLifeValue: input.expirySettings.defaultShelfLifeValue ?? null,
                defaultShelfLifeUnit: input.expirySettings.defaultShelfLifeUnit ?? null,
              },
              tx
            )
          }

          if (input.openingStock && openingLines && deps.openingStock) {
            const posted = await postOpeningStock(deps.openingStock, {
              tx,
              actorId,
              orgId,
              itemId: res.row.id,
              itemName: res.row.name,
              isBatchTracked: tracking.isBatchTracked,
              opening: { lines: openingLines },
            })
            if (!posted.ok) {
              // Rollback compensation for stateless DB drivers (neon-http) where tx rollback is a no-op
              await repo.deleteCreatedItemOnFailure(orgId, res.row.id, tx)

              let errorCode: Code = Err.ITEM_OPENING_STOCK_FAILED
              if (
                posted.error === "STOCK_MOVEMENT_EXPIRY_DATE_REQUIRED" ||
                posted.error === "BATCH_DATES_INVALID" ||
                posted.error === Err.ITEM_EXPIRY_DATE_REQUIRED
              ) {
                errorCode = Err.ITEM_EXPIRY_DATE_REQUIRED
              } else if (
                posted.error === "STOCK_MOVEMENT_BATCH_REQUIRED" ||
                posted.error === Err.ITEM_OPENING_STOCK_BATCH_REQUIRED
              ) {
                errorCode = Err.ITEM_OPENING_STOCK_BATCH_REQUIRED
              } else if (
                posted.error === "STOCK_MOVEMENT_BATCH_NOT_TRACKED" ||
                posted.error === Err.ITEM_OPENING_STOCK_BATCH_NOT_TRACKED
              ) {
                errorCode = Err.ITEM_OPENING_STOCK_BATCH_NOT_TRACKED
              } else if (posted.error && posted.error in Err) {
                errorCode = posted.error as Code
              }

              return abort(failure(errorCode, posted.msg))
            }
          }

          return { id: res.row.id, name: res.row.name }
        })
      )
      if (isFailure(outcome)) return toFail(outcome)

      const dto = await loadDetail(orgId, outcome.id)
      if (!dto) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.notFound })
      await activityLog.log({
        action: ITEM_AUDIT_EVENTS.CREATED,
        actorId,
        orgId,
        resourceId: outcome.id,
        metadata: { name: outcome.name, categoryId: input.categoryId },
      })
      return ok({ data: dto, msg: "Item created" })
    },

    /**
     * Opening stock for an item that already exists (import). Same engine and journal as item creation
     * (type "opening", Dr Inventory / Cr Opening Balance Equity). Safe to retry: the posting's source id comes from the
     * import job and the row, so a row that already posted is reported as done and posts nothing. A new row is refused
     * when the item already has stock movements at that location.
     */
    async postExistingOpeningStock(
      actorId: string,
      orgId: string,
      input: ExistingOpeningRow
    ): Promise<Result<{ itemId: string; sourceId: string; alreadyPosted: boolean }, Code>> {
      if (!(await can(actorId, "update:item", orgId))) return forbidden()
      if (!deps.openingStock || !deps.existingStock) return fail({ error: Err.ITEM_OPENING_STOCK_FAILED, msg: "Opening stock is not available" })
      const existing = deps.existingStock
      const outcome = await abortable(() =>
        repo.transaction(async (tx) => {
          await repo.lockOrgItems(orgId, tx)
          const current = await repo.findById(orgId, input.itemId, tx)
          if (!current) return failure(Err.ITEM_NOT_FOUND, MSG.notFound)
          const bad = checkExistingOpeningRow(input, current)
          if (bad) return failure(bad.error, bad.msg)
          const sourceId = existingOpeningSourceId(input)
          // A retry comes first: its movement is there, so the "already has movements" check below must not see it.
          if (await existing.openingPosted(orgId, sourceId, tx)) return { itemId: current.id, sourceId, alreadyPosted: true }
          if (await existing.hasMovementsAt(orgId, input.itemId, input.locationId, tx)) {
            return failure(
              Err.ITEM_OPENING_STOCK_LOCATION_HAS_MOVEMENTS,
              "This item already has stock movements at this location. Opening stock is only for a location with no history."
            )
          }
          const factors = await loadFactors(current.unitCollectionId, tx)
          const currency = (deps.openingStock!.findOrgCurrency ? await deps.openingStock!.findOrgCurrency(orgId, tx) : null) ?? "USD"
          const normalized = normalizeOpeningStock(
            {
              lines: [
                {
                  locationId: input.locationId,
                  quantity: input.quantity,
                  unitId: input.unitId ?? null,
                  cost: input.cost ?? null,
                  postedAt: input.asOf!,
                  manufacturedOn: input.manufacturedOn ?? null,
                  batch: { number: input.batchNumber!.trim(), manufacturedOn: input.manufacturedOn ?? null, expiresOn: input.expiresOn ?? null },
                },
              ],
            },
            { baseUnitId: current.baseUnitId, factors },
            new Date().toISOString(),
            currency
          )
          if (!normalized.ok) return failure(normalized.violation.error, normalized.violation.msg)
          const posted = await postOpeningStock(deps.openingStock!, {
            tx,
            actorId,
            orgId,
            itemId: current.id,
            itemName: current.name,
            isBatchTracked: current.isBatchTracked,
            opening: { lines: normalized.lines },
            source: { id: sourceId, ref: `import ${input.importJobId}` },
          })
          if (!posted.ok) {
            const known = posted.error && posted.error in Err ? (posted.error as Code) : Err.ITEM_OPENING_STOCK_FAILED
            return abort(failure(known, posted.msg))
          }
          return { itemId: current.id, sourceId, alreadyPosted: false }
        })
      )
      if (isFailure(outcome)) return toFail(outcome)
      if (!outcome.alreadyPosted) {
        await activityLog.log({
          action: ITEM_AUDIT_EVENTS.UPDATED,
          actorId,
          orgId,
          resourceId: outcome.itemId,
          metadata: { openingStockImportJob: input.importJobId },
        })
      }
      return ok({ data: outcome, msg: outcome.alreadyPosted ? "Opening stock was already posted" : "Opening stock posted" })
    },

    async update(
      actorId: string,
      orgId: string,
      itemId: string,
      input: UpdateItemInput
    ): Promise<Result<ItemDto, Code>> {
      if (!(await can(actorId, "update:item", orgId))) return forbidden()
      const batchModuleOn = await batchModuleEnabled(orgId)
      const outcome = await abortable(() =>
        repo.transaction(async (tx) => {
          await repo.lockOrgItems(orgId, tx)
          const current = await repo.findById(orgId, itemId, tx)
          if (!current) return failure(Err.ITEM_NOT_FOUND, MSG.notFound)
          // Weighted average can be chosen on a new item, or on an item with no stock movements yet (the lock
          // check below refuses any method change after movements). An item with stock goes through the
          // conversion endpoint, which checks the stock against the cost records first.

          // checks first (reads only) ...
          if (input.categoryId !== undefined && input.categoryId !== current.categoryId) {
            const category = rules.requireCategory(await categoryRepo.findById(orgId, input.categoryId, tx))
            if (!category.ok) return fromViolation(category.violation)
          }
          const badTaxClass = await checkTaxClass(orgId, input.taxClassId)
          if (badTaxClass) return fromViolation(badTaxClass.violation)
          if (
            input.name !== undefined &&
            input.name !== current.name &&
            (await repo.nameTaken(orgId, input.name, itemId, tx))
          )
            return failure(Err.ITEM_NAME_TAKEN, MSG.nameTaken)
          if (
            input.sku &&
            input.sku.toLowerCase() !== current.sku?.toLowerCase() &&
            (await repo.skuTaken(orgId, input.sku, itemId, tx))
          )
            return failure(Err.ITEM_SKU_EXISTS, MSG.skuExists)
          if (
            input.barcode &&
            input.barcode !== current.barcode &&
            (await repo.barcodeTaken(orgId, input.barcode, itemId, tx))
          )
            return failure(Err.ITEM_BARCODE_EXISTS, MSG.barcodeExists)

          // SPEC bill-of-materials R12: deactivating the item or turning off can_assembled is blocked
          // while an active BOM uses it as the output.
          const blocksBom =
            (input.isActive === false && current.isActive) ||
            (input.canAssembled === false && current.canAssembled)
          if (blocksBom && bomUsage) {
            const bomViolation = rules.checkNoActiveBom(await bomUsage.hasActiveBomWithOutput(orgId, itemId, tx))
            // The ITEM_HAS_ACTIVE_BOM code lives in the BOM contracts; the item route error maps cover it.
            if (bomViolation) return fromViolation(bomViolation as unknown as RuleViolation<Code>)
          }

          const tracking = rules.effectiveTracking(current, input, { batchModuleOn })
          if (input.isBatchTracked === true && !tracking.isInventoryTracked)
            return failure(Err.ITEM_BATCH_REQUIRES_TRACKING, "Batch tracking requires inventory tracking")
          const trackingViolation = rules.checkTracking(tracking)
          if (trackingViolation) return fromViolation(trackingViolation)
          const requestedBatch = rules.checkRequestedBatchFlag(input, tracking, { batchModuleOn })
          if (requestedBatch) return fromViolation(requestedBatch)

          // The unit mode, base unit and collection never change on update (U0). Only a migration does.
          const unitChange = rules.pickUnitChange(current, input)
          const anyTransaction = () => hasAnyTransaction(orgId, itemId, tx)
          const unitViolation = rules.checkUnitUpdate(unitChange, unitChange ? await anyTransaction() : false)
          if (unitViolation) return fromViolation(unitViolation)

          const changed = rules.changedLockedFields(current, input, false)
          if (changed.length > 0) {
            const lock = rules.checkLock(changed, await anyTransaction())
            if (lock) return fromViolation(lock)
          }

          if (input.unitPrices !== undefined && input.unitPrices.length > 0) {
            // Prices are checked against the item's own collection (it never changes on update).
            const factors = await loadFactors(current.unitCollectionId, tx)
            const bad = checkUnitPrices(input.unitPrices, current.baseUnitId, factors)
            if (bad) return bad
          }

          // ... then writes
          const res = await repo.updateItem(
            orgId,
            itemId,
            {
              ...(input.name !== undefined && { name: input.name }),
              ...(input.description !== undefined && { description: input.description }),
              ...(input.sku !== undefined && { sku: input.sku }),
              ...(input.barcode !== undefined && { barcode: input.barcode }),
              ...(input.categoryId !== undefined && { categoryId: input.categoryId }),
              ...(input.taxClassId !== undefined && { taxClassId: input.taxClassId }),
              ...(input.canAssembled !== undefined && { canAssembled: input.canAssembled }),
              ...(input.isReturnable !== undefined && { isReturnable: input.isReturnable }),
              ...(input.costPrice !== undefined && { costPrice: input.costPrice }),
              ...(input.sellingPrice !== undefined && { sellingPrice: input.sellingPrice }),
              ...(input.isInventoryTracked !== undefined && {
                isInventoryTracked: tracking.isInventoryTracked,
              }),
              ...((input.isInventoryTracked !== undefined || input.isBatchTracked !== undefined) && {
                isBatchTracked: tracking.isBatchTracked,
              }),
              ...(input.isExpiryTracked !== undefined && { isExpiryTracked: input.isExpiryTracked }),
              ...(input.inventoryValuationMethod !== undefined && {
                inventoryValuationMethod: input.inventoryValuationMethod,
              }),
              ...(input.isActive !== undefined && { isActive: input.isActive }),
            },
            tx
          )
          if (!res.ok) return abort(writeFailure(res.reason))

          if (input.unitPrices !== undefined)
            await repo.replaceUnitPrices(orgId, itemId, toUnitPriceRows(input.unitPrices), tx)


          if (input.allowNegativeStock !== undefined || input.reorderPoint !== undefined)
            await repo.upsertSettings(
              orgId,
              itemId,
              {
                ...(input.allowNegativeStock !== undefined && {
                  allowNegativeStock: input.allowNegativeStock,
                }),
                ...(input.reorderPoint !== undefined && { reorderPoint: input.reorderPoint }),
              },
              tx
            )

          if (input.expirySettings !== undefined)
            await repo.upsertExpirySettings(
              orgId,
              itemId,
              {
                defaultShelfLifeValue: input.expirySettings?.defaultShelfLifeValue ?? null,
                defaultShelfLifeUnit: input.expirySettings?.defaultShelfLifeUnit ?? null,
              },
              tx
            )
          return { id: itemId }
        })
      )
      if (isFailure(outcome)) return toFail(outcome)

      const dto = await loadDetail(orgId, itemId)
      if (!dto) return fail({ error: Err.ITEM_NOT_FOUND, msg: MSG.notFound })
      await activityLog.log({
        action: ITEM_AUDIT_EVENTS.UPDATED,
        actorId,
        orgId,
        resourceId: itemId,
        metadata: { name: input.name, isActive: input.isActive },
      })
      return ok({ data: dto, msg: "Item updated" })
    },

    async remove(actorId: string, orgId: string, itemId: string): Promise<Result<{ id: string }, Code>> {
      if (!(await can(actorId, "delete:item", orgId))) return forbidden()
      const outcome = await repo.transaction(async (tx) => {
        await repo.lockOrgItems(orgId, tx)
        const item = await repo.findById(orgId, itemId, tx)
        if (!item) return failure(Err.ITEM_NOT_FOUND, MSG.notFound)

        const bad = rules.checkDeletable(await stock.hasMovements(orgId, itemId))
        if (bad) return fromViolation(bad)

        const res = await repo.deleteItem(orgId, itemId, tx)
        if (!res.ok)
          return res.reason === "has_history"
            ? failure(Err.ITEM_HAS_HISTORY, "This item has stock history")
            : failure(Err.ITEM_NOT_FOUND, MSG.notFound)
        return { name: item.name }
      })
      if (isFailure(outcome)) return toFail(outcome)

      await activityLog.log({
        action: ITEM_AUDIT_EVENTS.DELETED,
        actorId,
        orgId,
        resourceId: itemId,
        metadata: { name: outcome.name },
      })
      return ok({ data: { id: itemId }, msg: "Item deleted" })
    },
  }
}
