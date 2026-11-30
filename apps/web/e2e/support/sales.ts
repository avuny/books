import type { APIRequestContext } from "@playwright/test"
import { API_URL } from "./env.ts"
import { uniqueId, type Account } from "./api.ts"

interface Envelope<T> {
  success: boolean
  data: T
}

async function call<T>(
  request: APIRequestContext,
  account: Account,
  method: "GET" | "POST",
  path: string,
  data?: unknown
): Promise<T> {
  const res = await request.fetch(`${API_URL}/api${path}`, {
    method,
    data,
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `${method} ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

type IdOnly = { id: string }
type Page<T> = { items?: T[] } | T[]
const firstOf = <T>(page: Page<T>): T | undefined =>
  Array.isArray(page) ? page[0] : page.items?.[0]

export interface DraftInvoiceSeed {
  invoiceId: string
  invoiceNumber: string
  orderId: string
  deliveryId: string
  itemName: string
  /** Billed quantity on the draft (what the delivery left uninvoiced). */
  billedQty: string
}

/**
 * Arrange helper: builds the whole chain through the real API, no mocks:
 * unit, category, warehouse with a stockable bin, item with opening stock, customer,
 * confirmed sales order (5), posted delivery (4), then a draft invoice for that delivery.
 */
export async function seedDraftInvoice(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<DraftInvoiceSeed> {
  const tag = uniqueId()
  const org = `/organizations/${orgId}`
  const unit = await call<IdOnly>(
    request,
    account,
    "POST",
    `/unit${org}/units`,
    {
      name: `Piece ${tag}`,
      symbol: `pc${tag}`.slice(0, 8),
      type: "count",
    }
  )
  const category = await call<IdOnly>(
    request,
    account,
    "POST",
    `/itemCategory${org}/item-categories`,
    {
      name: `Category ${tag}`,
    }
  )
  const warehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `W${tag}`.slice(0, 12).toUpperCase(),
      name: `Warehouse ${tag}`,
      createDefaultLocation: true,
    }
  )
  // A fresh organization has one warehouse, so its stockable bin is the only stockable location.
  const locations = await call<Page<IdOnly & { isStockable?: boolean }>>(
    request,
    account,
    "GET",
    `/warehouseLocation${org}/locations`
  )
  const all = Array.isArray(locations) ? locations : (locations.items ?? [])
  const location = all.find((l) => l.isStockable) ?? all[0]
  if (!location) throw new Error("the warehouse has no default location")
  const itemName = `Widget ${tag}`
  const item = await call<IdOnly>(
    request,
    account,
    "POST",
    `/item${org}/items`,
    {
      name: itemName,
      categoryId: category.id,
      baseUnitId: unit.id,
      sellingPrice: "100",
      costPrice: "40",
      openingStock: {
        lines: [{ locationId: location.id, quantity: "50", cost: "40" }],
      },
    }
  )
  const customer = await call<IdOnly>(
    request,
    account,
    "POST",
    `/party${org}/parties`,
    {
      roles: ["CUSTOMER"],
      partyType: "ORGANIZATION",
      displayName: `Customer ${tag}`,
    }
  )
  const today = new Date().toISOString().slice(0, 10)
  const order = await call<{ id: string; lines: IdOnly[] }>(
    request,
    account,
    "POST",
    `/salesOrder${org}/sales-orders`,
    {
      partyId: customer.id,
      orderDate: today,
      warehouseId: warehouse.id,
      lines: [
        {
          itemId: item.id,
          locationId: location.id,
          unitId: unit.id,
          orderedQty: "5",
          unitPrice: "10000",
        },
      ],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/salesOrder${org}/sales-orders/${order.id}/confirm`
  )
  const delivery = await call<IdOnly>(
    request,
    account,
    "POST",
    `/salesDelivery${org}/sales-orders/${order.id}/deliveries`,
    {
      deliveryDate: today,
      lines: [{ salesOrderLineId: order.lines[0]!.id, quantity: "4" }],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/salesDelivery${org}/sales-deliveries/${delivery.id}/post`
  )
  const invoice = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/salesInvoice${org}/sales-deliveries/${delivery.id}/invoice-draft`,
    { invoiceDate: today }
  )
  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.number,
    orderId: order.id,
    deliveryId: delivery.id,
    itemName,
    billedQty: "4",
  }
}
