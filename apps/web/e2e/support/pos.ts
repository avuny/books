import type { APIRequestContext } from "@playwright/test"

import { uniqueId, type Account } from "./api.ts"
import { call, seedCatalog, type Catalog } from "./sales.ts"

/** One completed quick sale, and the catalog it was rung up from. */
export interface CompletedPosSale {
  saleId: string
  /** The item's name as the receipt prints it, so a caller can assert the line rather than a blank. */
  itemName: string
  catalog: Catalog
}

/**
 * One quick sale, completed through the real API (#1381).
 *
 * The receipt is the one customer-facing screen no routed capture reaches: it is a dialog behind a
 * sale that exists, and `SCREENS` is a list of paths. Ringing the sale up through the POS screen
 * inside every locale, scheme and viewport would make the capture pay for the whole cashier flow
 * each time, so the sale is created the way this harness already seeds posted invoices and
 * adjustments - through the API - and the capture opens the receipt from the sale history. That is
 * the same dialog a cashier sees after a sale: `sale-history.tsx` and `new-sale.tsx` both render
 * `ReceiptDialog`, so a picture taken from the history is a picture of the post-sale receipt.
 *
 * Two units at the item's own price, so the receipt shows a line total that is not the unit price
 * and a reviewer can see the arithmetic on the paper. The price is the catalog's, not a number of
 * my own: the endpoint refuses a line whose price is not the one it resolves for the item
 * (`POS_SALE_PRICE_MISMATCH`, the price lockdown of #801), which is what the first run of this
 * capture learned the honest way.
 */
export async function seedCompletedPosSale(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<CompletedPosSale> {
  const catalog = await seedCatalog(request, account, orgId)
  const sale = await call<{ id: string }>(
    request,
    account,
    "POST",
    `/posSale/organizations/${orgId}/pos-sales`,
    {
      // A fresh key per seed: the endpoint treats a repeated key as a retry of the same sale and
      // would hand back the previous one instead of ringing a second.
      idempotencyKey: `capture-pos-${uniqueId()}`,
      lines: [
        {
          itemId: catalog.itemId,
          quantity: "2",
          unitId: catalog.unitId,
          locationId: catalog.locationId,
          unitPrice: toMinorUnits(catalog.sellingPrice),
          discountAmount: "0",
          taxRateBps: 0,
        },
      ],
      paymentMethod: "CASH",
    }
  )
  // #1549: one request per document, so a completed sale is the create plus four advances. The seed drives
  // them the way the cashier's screen does, which is also what makes the receipt a real completed sale.
  let status = "PROCESSING"
  let saleId = sale.id
  for (let step = 0; step < 5 && status === "PROCESSING"; step++) {
    const advanced = await call<{ id: string; status: string }>(
      request,
      account,
      "POST",
      `/posSale/organizations/${orgId}/pos-sales/${saleId}/advance`,
      {}
    )
    status = advanced.status
    saleId = advanced.id
  }
  if (status !== "COMPLETED")
    throw new Error(
      `capture pos sale: the seeded sale ended ${status}, not COMPLETED`
    )

  return { saleId, itemName: catalog.itemName, catalog }
}

/**
 * One quick sale abandoned after its order (#1589): the create prices and records it, one advance posts the
 * order, and the sale is left PROCESSING with three documents missing. That is exactly what a closed tab
 * leaves behind, and it is the state the history screen's Finish action exists for.
 */
export async function seedAbandonedPosSale(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{
  saleId: string
  salesOrderId: string
  itemName: string
  catalog: Catalog
}> {
  const catalog = await seedCatalog(request, account, orgId)
  const sale = await call<{ id: string; status: string }>(
    request,
    account,
    "POST",
    `/posSale/organizations/${orgId}/pos-sales`,
    {
      idempotencyKey: `resume-pos-${uniqueId()}`,
      lines: [
        {
          itemId: catalog.itemId,
          quantity: "1",
          unitId: catalog.unitId,
          locationId: catalog.locationId,
          unitPrice: toMinorUnits(catalog.sellingPrice),
          discountAmount: "0",
          taxRateBps: 0,
        },
      ],
      paymentMethod: "CASH",
    }
  )
  const advanced = await call<{
    id: string
    status: string
    salesOrderId: string | null
  }>(
    request,
    account,
    "POST",
    `/posSale/organizations/${orgId}/pos-sales/${sale.id}/advance`,
    {}
  )
  if (advanced.status !== "PROCESSING")
    throw new Error(
      `resume pos sale: the abandoned sale ended ${advanced.status}, not PROCESSING`
    )
  // The order the one advance posted. The list endpoint does not carry it, so a caller that needs to check the
  // order afterwards (the cancel spec) has to keep it from here.
  if (!advanced.salesOrderId)
    throw new Error("resume pos sale: the advance posted no order")
  return {
    saleId: sale.id,
    salesOrderId: advanced.salesOrderId,
    itemName: catalog.itemName,
    catalog,
  }
}

/** Major units to the integer minor units a POS line carries ("100" -> "10000"). */
function toMinorUnits(major: string): string {
  const [whole, fraction = ""] = major.split(".")
  return `${whole}${fraction.padEnd(2, "0").slice(0, 2)}`
}
