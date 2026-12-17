import { and, eq, inArray, or } from "drizzle-orm"
import { DEFAULT_PAYMENT_TERM_CODE } from "@avuny/contracts"
import { WAREHOUSE_TYPE_PHYSICAL } from "@avuny/contracts/warehouse"
import {
  items,
  organizations,
  paymentTerms,
  unitCollectionUnits,
  unitConversions,
  warehouseLocations,
  warehouses,
  type Tx,
} from "@avuny/db"
import { consumeDocumentQuota } from "@avuny/entitlements"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { lookupFactor } from "../unit-conversion/unit-conversion.rules.js"
import { createInventoryReservation } from "../inventory-reservation/index.js"
import { assertActiveRole } from "../party/index.js"
import { getPaymentTermService } from "../payment-term/index.js"
import { taxPortAdapter } from "../tax/tax-port.adapter.js"
import { resolveDocumentTax, resolveLinesTax } from "../tax/document-tax.js"
import { permissionChecker } from "../role/index.js"
import { createSalesOrderRepository } from "./sales-order.repository.js"
import { createSalesOrderService, type SalesOrderService } from "./sales-order.service.js"
import {
  itemUnitKey,
  locationKey,
  type ItemUnitPort,
  type ItemUnitResolution,
  type LocationPort,
  type LocationResolution,
  type OrgSettingsPort,
  type PaymentTermPort,
  type SalesOrderRepository,
  type CustomerPort,
  type TaxPort,
} from "./sales-order.types.js"

let _repo: SalesOrderRepository | undefined
let _service: SalesOrderService | undefined

export function getSalesOrderRepository(): SalesOrderRepository {
  return (_repo ??= createSalesOrderRepository({ db }))
}

type ItemRow = {
  id: string
  isActive: boolean
  isInventoryTracked: boolean
  baseUnitId: string
  unitCollectionId: string | null
  unitMode: string
}

type ConversionRule = { fromUnitId: string; toUnitId: string; factor: string }

/**
 * The answer for one line, from rows a batch already fetched (#1573). This is the single place the item
 * and unit rules live: `resolve` is the same batch of one, so a one-line document and a twenty-line
 * document cannot drift apart.
 */
function answerItemUnit(
  item: ItemRow | undefined,
  unitId: string,
  collectionFactors: Map<string, string>,
  globalRules: readonly ConversionRule[]
): ItemUnitResolution {
  if (!item) return { ok: false, reason: "item_not_found" }
  if (!item.isActive) return { ok: false, reason: "item_inactive" }
  if (!item.isInventoryTracked) return { ok: false, reason: "item_not_stocked" }
  if (unitId === item.baseUnitId)
    return { ok: true, baseUnitId: item.baseUnitId, factor: "1", factorSource: "base", derivedFrom: null }

  // A collection item answers from its own collection and never from a global rule (#568). A
  // single-unit item still carries a hidden one-unit collection, so the mode decides, not the id.
  if (item.unitMode === "collection" && item.unitCollectionId) {
    const factor = collectionFactors.get(`${item.unitCollectionId}:${unitId}`)
    if (!factor) return { ok: false, reason: "unit_not_in_collection" }
    return { ok: true, baseUnitId: item.baseUnitId, factor, factorSource: "collection", derivedFrom: null }
  }

  // A single-unit item accepts any unit an active global conversion connects to its base unit.
  const rule = globalRules.find(
    (r) =>
      (r.fromUnitId === item.baseUnitId && r.toUnitId === unitId) ||
      (r.fromUnitId === unitId && r.toUnitId === item.baseUnitId)
  )
  if (!rule) return { ok: false, reason: "unit_not_in_collection" }

  // One rule, one answer: lookupFactor answers "how many base units is one of this unit" and
  // inverts with the conversion module's own rounding when the stored rule runs the other way.
  const resolved = lookupFactor([{ ...rule, isActive: true }], unitId, item.baseUnitId)
  if (!resolved) return { ok: false, reason: "unit_not_in_collection" }
  return {
    ok: true,
    baseUnitId: item.baseUnitId,
    factor: resolved.factor,
    factorSource: "global",
    derivedFrom: { fromUnitId: rule.fromUnitId, toUnitId: rule.toUnitId },
  }
}

export const itemUnitAdapter: ItemUnitPort = {
  async resolve(orgId, itemId, unitId, tx?: Tx) {
    const answers = await this.resolveMany(orgId, [{ itemId, unitId }], tx)
    return answers.get(itemUnitKey(itemId, unitId)) ?? { ok: false, reason: "item_not_found" }
  },

  /**
   * Every line's item and unit in one round trip each (#1573): the order step cost a round trip per line
   * because each line re-read its item and, when it needed one, its conversion.
   */
  async resolveMany(orgId, requests, tx?: Tx) {
    const answers = new Map<string, ItemUnitResolution>()
    if (requests.length === 0) return answers
    const exec = tx ?? db

    const itemIds = [...new Set(requests.map((r) => r.itemId))]
    const itemRows = await exec
      .select({
        id: items.id,
        isActive: items.isActive,
        isInventoryTracked: items.isInventoryTracked,
        baseUnitId: items.baseUnitId,
        unitCollectionId: items.unitCollectionId,
        unitMode: items.unitMode,
      })
      .from(items)
      .where(and(eq(items.orgId, orgId), inArray(items.id, itemIds)))
    const byId = new Map<string, ItemRow>(itemRows.map((r) => [r.id, r]))

    // Which answers still need a conversion, and of which kind.
    const collectionIds = new Set<string>()
    const collectionUnits = new Set<string>()
    const globalPairs: { baseUnitId: string; unitId: string }[] = []
    for (const req of requests) {
      const item = byId.get(req.itemId)
      if (!item || req.unitId === item.baseUnitId) continue
      if (item.unitMode === "collection" && item.unitCollectionId) {
        collectionIds.add(item.unitCollectionId)
        collectionUnits.add(req.unitId)
      } else {
        globalPairs.push({ baseUnitId: item.baseUnitId, unitId: req.unitId })
      }
    }

    const collectionFactors = new Map<string, string>()
    if (collectionIds.size > 0) {
      const rows = await exec
        .select({
          unitCollectionId: unitCollectionUnits.unitCollectionId,
          unitId: unitCollectionUnits.unitId,
          conversionFactor: unitCollectionUnits.conversionFactor,
        })
        .from(unitCollectionUnits)
        .where(
          and(
            inArray(unitCollectionUnits.unitCollectionId, [...collectionIds]),
            inArray(unitCollectionUnits.unitId, [...collectionUnits])
          )
        )
      for (const row of rows) collectionFactors.set(`${row.unitCollectionId}:${row.unitId}`, row.conversionFactor)
    }

    let globalRules: ConversionRule[] = []
    if (globalPairs.length > 0) {
      const conditions = globalPairs.flatMap((p) => [
        and(eq(unitConversions.fromUnitId, p.baseUnitId), eq(unitConversions.toUnitId, p.unitId)),
        and(eq(unitConversions.fromUnitId, p.unitId), eq(unitConversions.toUnitId, p.baseUnitId)),
      ])
      globalRules = await exec
        .select({ fromUnitId: unitConversions.fromUnitId, toUnitId: unitConversions.toUnitId, factor: unitConversions.factor })
        .from(unitConversions)
        .where(and(eq(unitConversions.orgId, orgId), eq(unitConversions.isActive, true), or(...conditions)))
    }

    for (const req of requests) {
      answers.set(
        itemUnitKey(req.itemId, req.unitId),
        answerItemUnit(byId.get(req.itemId), req.unitId, collectionFactors, globalRules)
      )
    }
    return answers
  },
}

export const locationAdapter: LocationPort = {
  async validate(orgId, warehouseId, locationId, tx?: Tx) {
    const answers = await this.validateMany(orgId, [{ warehouseId, locationId }], tx)
    return answers.get(locationKey(warehouseId, locationId)) ?? { ok: false, reason: "location_not_found" }
  },

  /** Every line's warehouse and location in one round trip each, for the same reason as the items (#1573). */
  async validateMany(orgId, requests, tx?: Tx) {
    const answers = new Map<string, LocationResolution>()
    if (requests.length === 0) return answers
    const exec = tx ?? db

    const warehouseIds = [...new Set(requests.map((r) => r.warehouseId))]
    const warehouseRows = await exec
      .select({ id: warehouses.id, type: warehouses.type, isActive: warehouses.isActive })
      .from(warehouses)
      .where(and(eq(warehouses.orgId, orgId), inArray(warehouses.id, warehouseIds)))
    const warehouseById = new Map(warehouseRows.map((r) => [r.id, r]))

    const locationIds = [...new Set(requests.map((r) => r.locationId))]
    const locationRows = await exec
      .select({
        id: warehouseLocations.id,
        warehouseId: warehouseLocations.warehouseId,
        isStockable: warehouseLocations.isStockable,
        isActive: warehouseLocations.isActive,
        isBlocked: warehouseLocations.isBlocked,
      })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, orgId), inArray(warehouseLocations.id, locationIds)))
    const locationById = new Map(locationRows.map((r) => [r.id, r]))

    for (const req of requests) {
      const answer = ((): LocationResolution => {
        const wh = warehouseById.get(req.warehouseId)
        if (!wh || !wh.isActive) return { ok: false, reason: "warehouse_not_found" }
        if (wh.type !== WAREHOUSE_TYPE_PHYSICAL) return { ok: false, reason: "warehouse_not_physical" }
        const loc = locationById.get(req.locationId)
        if (!loc || !loc.isActive) return { ok: false, reason: "location_not_found" }
        if (loc.warehouseId !== req.warehouseId) return { ok: false, reason: "location_not_in_warehouse" }
        if (!loc.isStockable) return { ok: false, reason: "location_not_stockable" }
        if (loc.isBlocked) return { ok: false, reason: "location_blocked" }
        return { ok: true }
      })()
      answers.set(locationKey(req.warehouseId, req.locationId), answer)
    }
    return answers
  },
}

export const customerAdapter: CustomerPort = {
  async assertActiveCustomer(orgId, partyId, tx?: Tx) {
    const res = await assertActiveRole(orgId, partyId, "CUSTOMER", tx)
    if (res.success) return { ok: true }
    if (res.error === "PARTY_NOT_FOUND") return { ok: false, reason: "party_not_found" }
    if (res.error === "PARTY_ROLE_INACTIVE") return { ok: false, reason: "party_inactive" }
    return { ok: false, reason: "party_not_customer" }
  },
}

export const paymentTermAdapter: PaymentTermPort = {
  async getDefault(orgId) {
    await getPaymentTermService().ensureSystemTerms(orgId)
    const [row] = await db
      .select()
      .from(paymentTerms)
      .where(and(eq(paymentTerms.orgId, orgId), eq(paymentTerms.code, DEFAULT_PAYMENT_TERM_CODE)))
      .limit(1)
    return row ?? null
  },
  async get(orgId, id, tx?: Tx) {
    const [row] = await (tx ?? db)
      .select()
      .from(paymentTerms)
      .where(and(eq(paymentTerms.orgId, orgId), eq(paymentTerms.id, id)))
      .limit(1)
    return row ?? null
  },
}

export const orgSettingsAdapter: OrgSettingsPort = {
  async get(orgId) {
    const [row] = await db
      .select({ currency: organizations.defaultCurrency, timezone: organizations.timezone })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1)
    return row ?? null
  },
}

export { taxPortAdapter }

export function getSalesOrderService(): SalesOrderService {
  return (_service ??= createSalesOrderService({
    repository: getSalesOrderRepository(),
    items: itemUnitAdapter,
    locations: locationAdapter,
    customers: customerAdapter,
    paymentTerms: paymentTermAdapter,
    orgSettings: orgSettingsAdapter,
    reservations: createInventoryReservation({ db }),
    tax: taxPortAdapter("SALES_ORDER"),
    taxClassification: {
      resolve: (orgId, taxDate) => resolveDocumentTax(db, orgId, taxDate, "SALES_ORDER"),
      resolveLines: (orgId, taxDate, itemIds) =>
        resolveLinesTax(db, orgId, taxDate, "SALES_ORDER", itemIds),
    },
    quota: {
      consume: (tx, input) =>
        consumeDocumentQuota(tx, { ...input, quotaKey: "limit.sales_orders_per_month", source: "user" }),
    },
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const salesOrderService = new Proxy({} as SalesOrderService, {
  get(_target, prop) {
    return (getSalesOrderService() as any)[prop]
  },
})
