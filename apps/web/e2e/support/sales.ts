// A seed's name is not its specification: check what a helper actually writes before relying on
// it. The order seeds run in can change what the API accepts - seedTaxedPurchase creates the
// organization's tax codes, and after that an untaxed sales order line is refused with
// TAX_CLASS_UNRESOLVED (#1128, run 51834669325), so the sales documents seed before it.
import type { APIRequestContext } from "@playwright/test"
import { API_URL } from "./env.ts"
import { createActiveTestTaxCode, uniqueId, type Account } from "./api.ts"

interface Envelope<T> {
  success: boolean
  data: T
}

export async function call<T>(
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

export interface DraftInvoiceSeed {
  invoiceId: string
  /** Null: a draft holds no number until it is issued (#2145). Use postDraftInvoice for the number. */
  invoiceNumber: string | null
  orderId: string
  deliveryId: string
  itemName: string
  /** Billed quantity on the draft (what the delivery left uninvoiced). */
  billedQty: string
}

export interface Catalog {
  tag: string
  org: string
  unitId: string
  warehouseId: string
  /** The warehouse's own name, so a caller can pick it in a picker instead of trusting the default. */
  warehouseName: string
  locationId: string
  /** The stockable bin's own name, as the locations endpoint returns it. */
  locationName: string
  categoryId: string
  itemId: string
  itemName: string
  /** The item's selling price in major units, as it was created: what a sale line must send. */
  sellingPrice: string
}

/** Unit, category, warehouse with a stockable bin, and an item with 50 on hand, all through the real API. */
export async function seedCatalog(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<Catalog> {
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
  const warehouseName = `Warehouse ${tag}`
  const warehouse = await call<IdOnly>(
    request,
    account,
    "POST",
    `/warehouse${org}/warehouses`,
    {
      code: `W${tag}`.slice(0, 12).toUpperCase(),
      name: warehouseName,
      createDefaultLocation: true,
    }
  )
  // The org may already hold other warehouses, so take the stockable bin of the one just created.
  const locations = await call<
    Page<
      IdOnly & { name?: string; warehouseId?: string; isStockable?: boolean }
    >
  >(request, account, "GET", `/warehouseLocation${org}/locations`)
  const all = Array.isArray(locations) ? locations : (locations.items ?? [])
  const mine = all.filter((l) => l.warehouseId === warehouse.id)
  const location = mine.find((l) => l.isStockable) ?? mine[0]
  if (!location) throw new Error("the warehouse has no default location")
  if (!location.name) {
    throw new Error(`the location ${location.id} came back with no name`)
  }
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
  return {
    tag,
    org,
    unitId: unit.id,
    warehouseId: warehouse.id,
    warehouseName,
    locationId: location.id,
    locationName: location.name,
    categoryId: category.id,
    itemId: item.id,
    itemName,
    sellingPrice: "100",
  }
}

export interface ConfirmedOrderSeed {
  orderId: string
  orderNumber: string
  orderLineId: string
  itemName: string
  /** Quantity ordered (stock on hand is 50). */
  orderedQty: string
  org: string
}

/** Arrange helper: catalog, customer and a confirmed sales order of 5 at 100.00, nothing delivered yet. */
export async function seedConfirmedOrder(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opts: { partyName?: string; requestedDeliveryDate?: string } = {}
): Promise<ConfirmedOrderSeed> {
  const c = await seedCatalog(request, account, orgId)
  const { tag, org, itemName } = c
  const customer = await call<IdOnly>(
    request,
    account,
    "POST",
    `/party${org}/parties`,
    {
      roles: ["CUSTOMER"],
      partyType: "ORGANIZATION",
      // A frame is judged on what it shows, and a hashed party name shows nothing: it has no word
      // shapes to wrap or clip, so a card that breaks a long name looks the same as one that fits it.
      displayName: opts.partyName ?? `Customer ${tag}`,
    }
  )
  const today = new Date().toISOString().slice(0, 10)
  const order = await call<{ id: string; number: string; lines: IdOnly[] }>(
    request,
    account,
    "POST",
    `/salesOrder${org}/sales-orders`,
    {
      partyId: customer.id,
      orderDate: today,
      ...(opts.requestedDeliveryDate
        ? { requestedDeliveryDate: opts.requestedDeliveryDate }
        : {}),
      warehouseId: c.warehouseId,
      lines: [
        {
          itemId: c.itemId,
          locationId: c.locationId,
          unitId: c.unitId,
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
  return {
    orderId: order.id,
    orderNumber: order.number,
    orderLineId: order.lines[0]!.id,
    itemName,
    orderedQty: "5",
    org,
  }
}

/**
 * Arrange helper: confirmed sales order (5), posted delivery (4), then a draft invoice for that delivery.
 *
 * `header.dueDate` exists for the dashboard captures: the To do widget counts only invoices past
 * their due date (dashboard.attention.ts reads the aging report's non-CURRENT buckets), so a fixture
 * that leaves the due date to the payment term cannot fill it. Delivery and invoice dates stay today
 * unless `header.invoiceDate` says otherwise, so a caller that only wants an overdue row does not
 * move anything into an earlier accounting period.
 */
export async function seedDraftInvoice(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  header: {
    invoiceDate?: string
    dueDate?: string
    partyName?: string
    requestedDeliveryDate?: string
  } = {}
): Promise<DraftInvoiceSeed> {
  const o = await seedConfirmedOrder(request, account, orgId, {
    ...(header.partyName ? { partyName: header.partyName } : {}),
    ...(header.requestedDeliveryDate
      ? { requestedDeliveryDate: header.requestedDeliveryDate }
      : {}),
  })
  const { org, itemName } = o
  const order = { id: o.orderId, lines: [{ id: o.orderLineId }] }
  const today = new Date().toISOString().slice(0, 10)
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
    {
      invoiceDate: header.invoiceDate ?? today,
      ...(header.dueDate ? { dueDate: header.dueDate } : {}),
    }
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

/**
 * Posts a seeded draft and returns the number it was issued (#2145).
 *
 * A draft holds no number, so a caller that expects to see one on screen - a printed document, a
 * picker of posted invoices, a detail heading - has to post first and take the number from the
 * posted document rather than from the draft it created.
 */
export async function postDraftInvoice(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  invoiceId: string
): Promise<string> {
  const posted = await call<{ number: string | null }>(
    request,
    account,
    "POST",
    `/salesInvoice/organizations/${orgId}/sales-invoices/${invoiceId}/post`,
    {}
  )
  if (!posted.number)
    throw new Error(`posted invoice ${invoiceId} has no number`)
  return posted.number
}

export interface TwoLineInvoiceSeed {
  invoiceId: string
  /** Null: a draft holds no number until it is issued (#2145). Use postDraftInvoice for the number. */
  invoiceNumber: string | null
  /** First line: 4 billed at 100.00. Second line: 3 billed at 50.00. Draft subtotal 550.00. */
  firstItem: string
  secondItem: string
}

/**
 * Arrange helper: confirmed order with two lines (5 at 100.00 and 4 at 50.00), one posted delivery of
 * 4 and 3, then a draft invoice for that delivery. Everything goes through the real API.
 */
export async function seedTwoLineDraftInvoice(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<TwoLineInvoiceSeed> {
  const c = await seedCatalog(request, account, orgId)
  const { org, tag } = c
  const secondName = `Gadget ${tag}`
  const second = await call<IdOnly>(
    request,
    account,
    "POST",
    `/item${org}/items`,
    {
      name: secondName,
      categoryId: c.categoryId,
      baseUnitId: c.unitId,
      sellingPrice: "50",
      costPrice: "20",
      openingStock: {
        lines: [{ locationId: c.locationId, quantity: "50", cost: "20" }],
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
      warehouseId: c.warehouseId,
      lines: [
        {
          itemId: c.itemId,
          locationId: c.locationId,
          unitId: c.unitId,
          orderedQty: "5",
          unitPrice: "10000",
        },
        {
          itemId: second.id,
          locationId: c.locationId,
          unitId: c.unitId,
          orderedQty: "4",
          unitPrice: "5000",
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
      lines: [
        { salesOrderLineId: order.lines[0]!.id, quantity: "4" },
        { salesOrderLineId: order.lines[1]!.id, quantity: "3" },
      ],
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
    firstItem: c.itemName,
    secondItem: secondName,
  }
}

export interface DraftBillSeed {
  billId: string
  billNumber: string
  itemName: string
  /** Billed quantity, net amount (minor units) and tax rate (bps) on the draft. */
  billedQty: string
}

/**
 * Arrange helper: confirmed purchase order (10 at 40.00), posted receipt (10 accepted),
 * then a draft vendor bill for that receipt.
 */
export async function seedDraftBill(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<DraftBillSeed> {
  const c = await seedCatalog(request, account, orgId)
  const org = c.org
  const vendor = await call<IdOnly>(
    request,
    account,
    "POST",
    `/party${org}/parties`,
    {
      roles: ["VENDOR"],
      partyType: "ORGANIZATION",
      displayName: `Vendor ${c.tag}`,
    }
  )
  const today = new Date().toISOString().slice(0, 10)
  const order = await call<{ id: string; lines: IdOnly[] }>(
    request,
    account,
    "POST",
    `/purchaseOrder${org}/purchase-orders`,
    {
      partyId: vendor.id,
      orderDate: today,
      warehouseId: c.warehouseId,
      lines: [
        {
          itemId: c.itemId,
          locationId: c.locationId,
          unitId: c.unitId,
          orderedQty: "10",
          unitPrice: "4000",
        },
      ],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/purchaseOrder${org}/purchase-orders/${order.id}/confirm`
  )
  const receipt = await call<IdOnly>(
    request,
    account,
    "POST",
    `/purchaseReceipt${org}/purchase-orders/${order.id}/receipts`,
    {
      receiptDate: today,
      lines: [
        {
          purchaseOrderLineId: order.lines[0]!.id,
          unitId: c.unitId,
          locationId: c.locationId,
          receivedQty: "10",
          acceptedQty: "10",
          isDirect: true,
        },
      ],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/purchaseReceipt${org}/purchase-receipts/${receipt.id}/post`
  )
  const bill = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/vendorBill${org}/vendor-bills/from-receipt`,
    {
      purchaseReceiptId: receipt.id,
      invoiceDate: today,
    }
  )
  return {
    billId: bill.id,
    billNumber: bill.number,
    itemName: c.itemName,
    billedQty: "10",
  }
}

export interface TaxedOrderSeed {
  orderId: string
  orderNumber: string
  vatCode: string
  whtCode: string
}

/**
 * Arrange helper for the tax adoption screens (issue #583): two TEST tax codes (VAT-like ADDED at 1000 bps and a
 * WITHHELD one at 500 bps, never statutory figures) and a sales order with one line on each. Drafts stay drafts
 * unless `confirm` is set, which also writes the tax snapshot.
 */
export async function seedTaxedOrder(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opts: { confirm?: boolean } = {}
): Promise<TaxedOrderSeed> {
  const c = await seedCatalog(request, account, orgId)
  const { org, tag } = c
  const vat = await createActiveTestTaxCode(
    request,
    account,
    orgId,
    `TEST-VAT-${tag}`,
    1000
  )
  const wht = await createActiveTestTaxCode(
    request,
    account,
    orgId,
    `TEST-WHT-${tag}`,
    500,
    "WITHHELD"
  )
  // #1390: the order path now asks the classifier instead of trusting the code on the line, and an organization
  // with tax codes but no rule has nothing to classify with, so the order is refused with TAX_CLASS_UNRESOLVED.
  // A real organization gets its rules with the tax profile, so the arrange creates the one a profile would: no
  // conditions, so it answers every sales document, pointing at the VAT code the lines already carry.
  await call<IdOnly>(request, account, "POST", `/tax${org}/tax/rules`, {
    priority: 10,
    effectiveFrom: "2026-01-01",
    direction: "SALES",
    resultTaxCodeId: vat.id,
  })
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
  const line = (taxCodeId: string) => ({
    itemId: c.itemId,
    locationId: c.locationId,
    unitId: c.unitId,
    orderedQty: "2",
    unitPrice: "10000",
    discountAmount: "0",
    discountRateBps: 0,
    taxRateBps: 0,
    taxCodeId,
  })
  const order = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/salesOrder${org}/sales-orders`,
    {
      partyId: customer.id,
      orderDate: today,
      warehouseId: c.warehouseId,
      lines: [line(vat.id), line(wht.id)],
    }
  )
  if (opts.confirm) {
    await call<unknown>(
      request,
      account,
      "POST",
      `/salesOrder${org}/sales-orders/${order.id}/confirm`
    )
  }
  return {
    orderId: order.id,
    orderNumber: order.number,
    vatCode: vat.code,
    whtCode: wht.code,
  }
}

export interface TaxedPurchaseSeed {
  orderId: string
  orderNumber: string
  billId: string
  billNumber: string
  vatCode: string
  whtCode: string
}

/**
 * Arrange helper for the purchasing tax screens (issue #586): two TEST PURCHASES tax codes (ADDED at 1000 bps and
 * WITHHELD at 500 bps, never statutory figures) and a purchase order with one line on each. A draft stays a draft
 * unless `confirm` is set. `withBill` also receives both lines and creates the draft vendor bill from the receipt,
 * which carries the codes of the order lines.
 */
export async function seedTaxedPurchase(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opts: { confirm?: boolean; withBill?: boolean; vendorName?: string } = {}
): Promise<TaxedPurchaseSeed> {
  const c = await seedCatalog(request, account, orgId)
  const { org, tag } = c
  const vat = await createActiveTestTaxCode(
    request,
    account,
    orgId,
    `TEST-VAT-${tag}`,
    1000,
    "ADDED",
    "PURCHASES"
  )
  const wht = await createActiveTestTaxCode(
    request,
    account,
    orgId,
    `TEST-WHT-${tag}`,
    500,
    "WITHHELD",
    "PURCHASES"
  )
  const vendor = await call<IdOnly>(
    request,
    account,
    "POST",
    `/party${org}/parties`,
    {
      roles: ["VENDOR"],
      partyType: "ORGANIZATION",
      displayName: opts.vendorName ?? `Vendor ${tag}`,
    }
  )
  const today = new Date().toISOString().slice(0, 10)
  const line = (taxCodeId: string) => ({
    itemId: c.itemId,
    locationId: c.locationId,
    unitId: c.unitId,
    orderedQty: "2",
    unitPrice: "10000",
    discountAmount: "0",
    discountRateBps: 0,
    taxRateBps: 0,
    taxCodeId,
  })
  const order = await call<{ id: string; number: string; lines: IdOnly[] }>(
    request,
    account,
    "POST",
    `/purchaseOrder${org}/purchase-orders`,
    {
      partyId: vendor.id,
      orderDate: today,
      warehouseId: c.warehouseId,
      lines: [line(vat.id), line(wht.id)],
    }
  )
  let bill = { id: "", number: "" }
  if (opts.confirm || opts.withBill) {
    await call<unknown>(
      request,
      account,
      "POST",
      `/purchaseOrder${org}/purchase-orders/${order.id}/confirm`
    )
  }
  if (opts.withBill) {
    const receipt = await call<IdOnly>(
      request,
      account,
      "POST",
      `/purchaseReceipt${org}/purchase-orders/${order.id}/receipts`,
      {
        receiptDate: today,
        lines: order.lines.map((l) => ({
          purchaseOrderLineId: l.id,
          unitId: c.unitId,
          locationId: c.locationId,
          receivedQty: "2",
          acceptedQty: "2",
          isDirect: true,
        })),
      }
    )
    await call<unknown>(
      request,
      account,
      "POST",
      `/purchaseReceipt${org}/purchase-receipts/${receipt.id}/post`
    )
    bill = await call<{ id: string; number: string }>(
      request,
      account,
      "POST",
      `/vendorBill${org}/vendor-bills/from-receipt`,
      {
        purchaseReceiptId: receipt.id,
        invoiceDate: today,
      }
    )
  }
  return {
    orderId: order.id,
    orderNumber: order.number,
    billId: bill.id,
    billNumber: bill.number,
    vatCode: vat.code,
    whtCode: wht.code,
  }
}

export interface PostedReturnSeed {
  returnId: string
  returnNumber: string
  deliveryId: string
  /** The posted invoice the delivery was billed on: the document a credit note is issued against. */
  invoiceId: string
  invoiceNumber: string
}

/**
 * A posted sales return, its posted invoice, and the invoice still owing - the three things the
 * sales-returns screen needs to show anything but an empty state (#2170).
 *
 * The invoice has to be **posted with money still owed**, because a credit note cannot exceed what
 * is still due and the invoice picker deliberately does not offer a fully paid one. The return has
 * to be **posted**, because the credit-note action only exists on a posted return: a draft return
 * cannot be linked to a note at all (`checkReturnLink` refuses a non-posted return).
 *
 * The return line names its allocation because a posted delivery has them, and the service refuses
 * a line on a delivery with allocations that does not say which batch slice it gives back.
 */
export async function seedPostedReturnWithOwedInvoice(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<PostedReturnSeed> {
  const org = `/organizations/${orgId}`
  const draft = await seedDraftInvoice(request, account, orgId)
  const invoiceNumber = await postDraftInvoice(
    request,
    account,
    orgId,
    draft.invoiceId
  )
  const returnable = await call<{
    lines: {
      salesDeliveryLineId: string
      allocations: { stockMovementLineId: string; returnableBaseQty: string }[]
      returnableBaseQty: string
    }[]
  }>(
    request,
    account,
    "GET",
    `/salesReturn${org}/sales-deliveries/${draft.deliveryId}/returnable-lines`
  )
  const line = returnable.lines.find((l) => l.returnableBaseQty !== "0")
  if (!line)
    throw new Error(
      `delivery ${draft.deliveryId} has nothing returnable after invoicing`
    )
  const allocation = line.allocations.find((a) => a.stockMovementLineId)
  if (!allocation)
    throw new Error(
      `delivery line ${line.salesDeliveryLineId} has no allocation to return against`
    )
  const today = new Date().toISOString().slice(0, 10)
  const created = await call<{ id: string; number: string }>(
    request,
    account,
    "POST",
    `/salesReturn${org}/sales-returns`,
    {
      salesDeliveryId: draft.deliveryId,
      returnDate: today,
      lines: [
        {
          salesDeliveryLineId: line.salesDeliveryLineId,
          quantity: "1",
          stockMovementLineId: allocation.stockMovementLineId,
          condition: "RESTOCK",
          reasonCode: "NOT_NEEDED",
        },
      ],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/salesReturn${org}/sales-returns/${created.id}/post`,
    {}
  )
  return {
    returnId: created.id,
    returnNumber: created.number,
    deliveryId: draft.deliveryId,
    invoiceId: draft.invoiceId,
    invoiceNumber,
  }
}

export interface PostedCustomerPaymentSeed {
  paymentId: string
  invoiceId: string
  invoiceNumber: string
  partyId: string
}

/**
 * Arrange helper: a posted invoice and a posted customer payment that settles it in full.
 *
 * The customer-payments list capture photographed an empty state (#1128), so every change to its
 * card landed on a frame that proved nothing. A list row needs a posted payment, and a posted
 * payment needs an invoice to allocate against: both come from the real API here.
 */
export async function seedPostedCustomerPayment(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opts: { partyName?: string; requestedDeliveryDate?: string } = {}
): Promise<PostedCustomerPaymentSeed> {
  const org = `/organizations/${orgId}`
  const draft = await seedDraftInvoice(request, account, orgId, opts)
  const invoiceNumber = await postDraftInvoice(
    request,
    account,
    orgId,
    draft.invoiceId
  )
  const invoice = await call<{ partyId: string; outstandingAmount: string }>(
    request,
    account,
    "GET",
    `/salesInvoice${org}/sales-invoices/${draft.invoiceId}`
  )
  const payment = await call<IdOnly>(
    request,
    account,
    "POST",
    `/customerPayment${org}/customer-payments`,
    {
      partyId: invoice.partyId,
      paymentDate: new Date().toISOString().slice(0, 10),
      method: "cash",
      allocations: [
        {
          salesInvoiceId: draft.invoiceId,
          amountMinor: invoice.outstandingAmount,
        },
      ],
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/customerPayment${org}/customer-payments/${payment.id}/post`,
    {}
  )
  return {
    paymentId: payment.id,
    invoiceId: draft.invoiceId,
    invoiceNumber,
    partyId: invoice.partyId,
  }
}

export interface PostedCreditNoteSeed {
  creditNoteId: string
  invoiceId: string
  invoiceNumber: string
  amountMinor: string
}

/**
 * Arrange helper: a posted invoice with a posted credit note for half of what it is owed.
 *
 * Same gap as the payment seed (#1128): the sales-credit-notes list had no seeded row, so its
 * capture only ever showed the empty state.
 */
export async function seedPostedCreditNote(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opts: {
    partyName?: string
    requestedDeliveryDate?: string
    reason?: string
  } = {}
): Promise<PostedCreditNoteSeed> {
  const org = `/organizations/${orgId}`
  const draft = await seedDraftInvoice(request, account, orgId, opts)
  const invoiceNumber = await postDraftInvoice(
    request,
    account,
    orgId,
    draft.invoiceId
  )
  const invoice = await call<{ outstandingAmount: string }>(
    request,
    account,
    "GET",
    `/salesInvoice${org}/sales-invoices/${draft.invoiceId}`
  )
  const amountMinor = (BigInt(invoice.outstandingAmount) / 2n).toString()
  const note = await call<IdOnly>(
    request,
    account,
    "POST",
    `/salesCreditNote${org}/sales-credit-notes`,
    {
      salesInvoiceId: draft.invoiceId,
      creditDate: new Date().toISOString().slice(0, 10),
      amountMinor,
      reason: opts.reason ?? "Capture seed credit",
    }
  )
  await call<unknown>(
    request,
    account,
    "POST",
    `/salesCreditNote${org}/sales-credit-notes/${note.id}/post`,
    {}
  )
  return {
    creditNoteId: note.id,
    invoiceId: draft.invoiceId,
    invoiceNumber,
    amountMinor,
  }
}
