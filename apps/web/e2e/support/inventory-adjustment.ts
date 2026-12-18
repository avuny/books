import type { APIRequestContext } from "@playwright/test"
import type { Account } from "./api.ts"
import { call, seedCatalog } from "./sales.ts"

interface IdOnly {
  id: string
}

export interface AdjustmentWithDifference {
  adjustmentId: string
  adjustmentNumber: string
  itemName: string
  /** The item the adjustment is written on, so a capture can open its own page (#1614). */
  itemId: string
  /** The warehouse and stockable bin the adjustment is written in, by their own names (#1261). */
  warehouseName: string
  locationName: string
  /** What the item has on hand when the adjustment is written. */
  onHandQuantity: string
  /** What the adjustment counts: below on hand, so the difference is real. */
  countedQuantity: string
}

/**
 * Arrange helper: an inventory adjustment in DRAFT that carries a real quantity difference, built
 * through the real API.
 *
 * `seedCatalog` supplies the unit, category, warehouse with a stockable bin, and an item with 50 on
 * hand. The adjustment counts 45 of that item, so the shortage is a genuine difference rather than
 * an empty draft, which is what makes the confirm step reachable: a confirmation with nothing to
 * post is not the screen the owner asked for.
 *
 * Nothing is confirmed here. The spec hovers the confirm action; posting the movement and the
 * journal is the product's job, not the fixture's.
 */
export async function seedAdjustmentWithDifference(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  countedQuantity = "45"
): Promise<AdjustmentWithDifference> {
  const catalog = await seedCatalog(request, account, orgId)
  const org = `/organizations/${orgId}`

  // The item API makes every inventory-tracked item batch-tracked, so an adjustment line on it
  // must name a batch or the service refuses with BATCH_REQUIRED. The opening stock the catalog
  // seed created is what puts a batch on the item.
  const batches = await call<{ items: (IdOnly & { batchNumber: string })[] }>(
    request,
    account,
    "GET",
    `/batch${org}/batches?itemId=${catalog.itemId}`
  )
  const batch = batches.items[0]
  if (!batch) {
    throw new Error(
      `the seeded item ${catalog.itemName} has no batch to adjust against`
    )
  }

  const reasons = await call<{ items: (IdOnly & { code?: string })[] }>(
    request,
    account,
    "GET",
    `/inventoryAdjustment${org}/inventory-adjustments/reasons`
  )
  const reason =
    reasons.items.find((r) => r.code === "COUNT_SHORTAGE") ?? reasons.items[0]
  if (!reason) {
    throw new Error("the organization has no inventory adjustment reason")
  }

  const created = await call<IdOnly & { number: string }>(
    request,
    account,
    "POST",
    `/inventoryAdjustment${org}/inventory-adjustments`,
    {
      date: new Date().toISOString().slice(0, 10),
      warehouseId: catalog.warehouseId,
      reasonId: reason.id,
      lines: [
        {
          itemId: catalog.itemId,
          locationId: catalog.locationId,
          unitId: catalog.unitId,
          batchId: batch.id,
          countedQuantity,
        },
      ],
    }
  )

  return {
    adjustmentId: created.id,
    adjustmentNumber: created.number,
    itemName: catalog.itemName,
    itemId: catalog.itemId,
    warehouseName: catalog.warehouseName,
    locationName: catalog.locationName,
    onHandQuantity: "50",
    countedQuantity,
  }
}

/**
 * The same arrangement, confirmed through the real API so it has posted its stock movement and its
 * journal entry.
 *
 * #1198 needs this: the details screen only shows a movement's label once the adjustment is
 * confirmed, because an unposted adjustment has no movement to name. The posting carries the
 * adjustment's own number as the movement's source reference, so the confirmed screen reads
 * `<number> · Inventory Adjustment · <posted date>`, which is the string a reviewer has to see.
 */
export async function seedConfirmedAdjustmentWithDifference(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  countedQuantity = "45"
): Promise<AdjustmentWithDifference> {
  const adjustment = await seedAdjustmentWithDifference(
    request,
    account,
    orgId,
    countedQuantity
  )
  await call(
    request,
    account,
    "POST",
    `/inventoryAdjustment/organizations/${orgId}/inventory-adjustments/${adjustment.adjustmentId}/confirm`
  )
  return adjustment
}
