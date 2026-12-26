import type { APIRequestContext } from "@playwright/test"

import { uniqueId, type Account } from "./api.ts"
import { call, seedCatalog } from "./sales.ts"

type IdOnly = { id: string }

/** Days before today as `YYYY-MM-DD`: a seeded document is dated relative to the run, never fixed (#1879). */
const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)

export interface PostedReceiptSeed {
  partyId: string
  partyName: string
  orderId: string
  orderNumber: string
  receiptId: string
  receiptNumber: string
  itemName: string
  /** Accepted quantity on the receipt: what the bill screen offers to invoice. */
  quantity: string
}

/**
 * One vendor, a confirmed purchase order and a **posted** receipt of 10, through the real API.
 *
 * The standalone vendor bill screen (#1652) needs this state to show anything: its line table is
 * empty until a posted receipt exists for the chosen supplier, because a bill invoices received
 * goods. Nothing in the harness created a purchasing document before this, so the dialog could not
 * be photographed at all - which is why the screen landed with a stated reason instead of a frame
 * (7879987998), and why the seeder is its own change.
 *
 * Dates are relative to the run: the fleet lost a night to a hardcoded expiry (#1879), and a seeded
 * document with a fixed date is the same defect waiting for its day to arrive.
 */
export async function seedPostedReceipt(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<PostedReceiptSeed> {
  const tag = uniqueId()
  const org = `/organizations/${orgId}`
  const catalog = await seedCatalog(request, account, orgId)

  // The item the purchase order buys. Created here rather than reusing the catalog's item because
  // a purchase line needs an inventory-tracked, returnable item, which is the shape the purchase
  // return integration suite seeds and the only one this flow is proven against.
  const itemName = `Purchased widget ${tag}`
  const item = await call<IdOnly>(
    request,
    account,
    "POST",
    `/item${org}/items`,
    {
      name: itemName,
      categoryId: catalog.categoryId,
      baseUnitId: catalog.unitId,
      canAssembled: false,
      isReturnable: true,
      isInventoryTracked: true,
      isExpiryTracked: false,
      inventoryValuationMethod: "fifo",
      allowNegativeStock: false,
    }
  )

  const partyName = `Supplier ${tag}`
  const party = await call<IdOnly>(
    request,
    account,
    "POST",
    `/party${org}/parties`,
    {
      roles: ["VENDOR"],
      partyType: "ORGANIZATION",
      displayName: partyName,
    }
  )

  const order = await call<{
    id: string
    number: string
    lines: { id: string }[]
  }>(request, account, "POST", `/purchaseOrder${org}/purchase-orders`, {
    partyId: party.id,
    orderDate: daysAgo(3),
    warehouseId: catalog.warehouseId,
    lines: [
      {
        itemId: item.id,
        locationId: catalog.locationId,
        unitId: catalog.unitId,
        orderedQty: "10",
        unitPrice: "100",
      },
    ],
  })
  await call(
    request,
    account,
    "POST",
    `/purchaseOrder${org}/purchase-orders/${order.id}/confirm`
  )

  const receipt = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/purchaseReceipt${org}/purchase-orders/${order.id}/receipts`,
    {
      receiptDate: daysAgo(1),
      lines: [
        {
          purchaseOrderLineId: order.lines[0]!.id,
          unitId: catalog.unitId,
          locationId: catalog.locationId,
          receivedQty: "10",
          acceptedQty: "10",
          isDirect: true,
        },
      ],
    }
  )
  await call(
    request,
    account,
    "POST",
    `/purchaseReceipt${org}/purchase-receipts/${receipt.id}/post`
  )

  return {
    partyId: party.id,
    partyName,
    orderId: order.id,
    orderNumber: order.number,
    receiptId: receipt.id,
    receiptNumber: receipt.number,
    itemName,
    quantity: "10",
  }
}
