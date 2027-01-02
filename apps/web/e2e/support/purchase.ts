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
  /** The receipt's only line: a return is written against it, not against the order line. */
  receiptLineId: string
  /** The catalog's location and unit, which a return line has to name. */
  locationId: string
  unitId: string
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

  const receipt = await call<{
    id: string
    number: string
    lines: { id: string }[]
  }>(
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
    receiptLineId: receipt.lines[0]!.id,
    locationId: catalog.locationId,
    unitId: catalog.unitId,
  }
}

export interface PostedPurchaseReturnSeed extends PostedReceiptSeed {
  billId: string
  billNumber: string
  returnId: string
  returnNumber: string
  /** How much of the receipt the return sends back: the figure the credit-note dialog credits. */
  returnedQuantity: string
}

/**
 * The posted receipt above, billed and then partly sent back: a bill of the whole receipt, posted,
 * and a **posted** return of 4 of the 10 against the billed quantity.
 *
 * The purchase-return dialog (#2205) is behind the Returns action on a receipt row, and its list is
 * empty until a return exists. The supplier credit-note dialog needs more than that: it credits the
 * *billed* lines of a posted return, so the return has to be against a posted bill and this seeder
 * writes both. One seeder, because the second screen's state is the first screen's state plus a bill
 * that the first one already needs to make its return BILLED.
 */
export async function seedPostedPurchaseReturn(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<PostedPurchaseReturnSeed> {
  const tag = uniqueId()
  const org = `/organizations/${orgId}`
  const receiptSeed = await seedPostedReceipt(request, account, orgId)
  const today = daysAgo(0)

  const bill = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/vendorBill${org}/vendor-bills/from-receipt`,
    {
      purchaseReceiptId: receiptSeed.receiptId,
      invoiceDate: today,
      supplierInvoiceNumber: `SUP-${tag}`,
    }
  )
  await call(
    request,
    account,
    "POST",
    `/vendorBill${org}/vendor-bills/${bill.id}/post`
  )

  const purchaseReturn = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/purchaseReturn${org}/purchase-receipts/${receiptSeed.receiptId}/returns`,
    {
      returnDate: today,
      reason: "Damaged in transit",
      lines: [
        {
          purchaseReceiptLineId: receiptSeed.receiptLineId,
          locationId: receiptSeed.locationId,
          quantity: "4",
          against: "BILLED",
        },
      ],
    }
  )
  await call(
    request,
    account,
    "POST",
    `/purchaseReturn${org}/purchase-returns/${purchaseReturn.id}/post`
  )

  return {
    ...receiptSeed,
    billId: bill.id,
    billNumber: bill.number,
    returnId: purchaseReturn.id,
    returnNumber: purchaseReturn.number,
    returnedQuantity: "4",
  }
}

/**
 * The posted return above, which is what puts a row in the credit-note list's pending section: the
 * section is derived from posted returns with credited-able billed quantity, so there is no separate
 * document to create here. The dialog reads the row's `purchaseReturnNumber` and the bill behind it,
 * both of which this seed guarantees exist.
 */
export const seedPendingSupplierCreditNote = seedPostedPurchaseReturn
