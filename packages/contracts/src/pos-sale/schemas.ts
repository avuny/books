import { z } from "@avuny/zod"
import { UNIT_QUANTITY_PATTERN } from "../unit/constants.js"
import {
  POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH,
  POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH,
  POS_SALE_MAX_LINES,
  POS_SALE_PAYMENT_METHODS,
  POS_SALE_STATUSES,
  POS_SALE_STEPS,
  POS_SALE_TAX_STATUSES,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const quantity = z.string().trim().regex(UNIT_QUANTITY_PATTERN, "Invalid quantity")
/** Integer minor units as a string (never a decimal). */
const minorAmount = z.string().trim().regex(/^\d{1,18}$/, "Invalid amount")

export const PosSaleStatusSchema = z.enum(POS_SALE_STATUSES)
export const PosSaleTaxStatusSchema = z.enum(POS_SALE_TAX_STATUSES)
export const PosSaleStepSchema = z.enum(POS_SALE_STEPS)
export const PosSalePaymentMethodSchema = z.enum(POS_SALE_PAYMENT_METHODS)

/**
 * One sale line. The client sends the unit, stock location and unit price it shows the cashier (from the item
 * options), so the server never has to convert a major-unit item price to minor units.
 */
export const PosSaleLineInputSchema = z.object({
  itemId: id,
  quantity,
  unitId: id,
  locationId: id,
  /** Price per unit in minor units of the organization currency. */
  unitPrice: minorAmount,
  /** Fixed discount on the line, minor units. */
  discountAmount: minorAmount.default("0"),
  /** Tax in basis points on the discounted line amount. */
  taxRateBps: z.number().int().min(0).max(100000).default(0),
})

/**
 * Create a quick sale. The client generates `idempotencyKey` once per sale and reuses it on every retry, so an
 * interrupted request resumes the same sale. `customerId` empty means a walk-in sale.
 */
export const CreatePosSaleSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH)
    .max(POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH),
  customerId: id.nullish(),
  lines: z.array(PosSaleLineInputSchema).min(1).max(POS_SALE_MAX_LINES),
  paymentMethod: PosSalePaymentMethodSchema,
  /** Cash only: the account to receive the payment. Defaults to the organization's default cash account. */
  paymentAccountId: id.nullish(),
})
export type CreatePosSale = z.infer<typeof CreatePosSaleSchema>

/**
 * What the sale was priced and classified from, resolved on the server when the sale row is created and stored
 * with it. Each step request then resumes from this instead of re-running the price authority and the tax
 * classifier, and a sale abandoned between steps still knows exactly what it was going to post (#1549).
 */
export const PosSaleResolvedRequestSchema = z.object({
  lines: z.array(PosSaleLineInputSchema),
  paymentMethod: PosSalePaymentMethodSchema,
  taxCodeId: id.nullable(),
  paymentAccountId: id.nullable(),
  partyId: id,
  /** True when the sale used the organization's walk-in customer, so every step knows what the receipt says. */
  isWalkIn: z.boolean(),
  /** Organization-local date the documents are dated. */
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Warehouse of each stock location the sale uses. */
  warehouseByLocation: z.record(z.string(), id),
})
export type PosSaleResolvedRequest = z.infer<typeof PosSaleResolvedRequestSchema>

export const PosSaleSchema = z.object({
  id,
  idempotencyKey: z.string(),
  status: PosSaleStatusSchema,
  customerId: id,
  isWalkIn: z.boolean(),
  salesOrderId: id.nullable(),
  salesDeliveryId: id.nullable(),
  salesInvoiceId: id.nullable(),
  customerPaymentId: id.nullable(),
  failedStep: PosSaleStepSchema.nullable(),
  errorCode: z.string().nullable(),
  /**
   * TAX_RESOLVED when the classification resolved, TAX_NOT_CONFIGURED when the organization has no tax
   * configuration. TAX_UNKNOWN is history only: rows whose stored evidence cannot say which of the two happened.
   */
  taxStatus: PosSaleTaxStatusSchema,
  createdBy: id.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type PosSale = z.infer<typeof PosSaleSchema>

/** One row of the sales history: a quick sale with the figures a cashier looks for. */
export const PosSaleListItemSchema = z.object({
  id,
  status: PosSaleStatusSchema,
  createdAt: timestamp,
  customerName: z.string().nullable(),
  isWalkIn: z.boolean(),
  invoiceId: id.nullable(),
  invoiceNumber: z.string().nullable(),
  /** Currency of the sale's newest document, or of the organization while it has posted none. */
  currency: z.string().nullable(),
  /**
   * What the sale is worth in minor units, from its newest document: the invoice once it is complete,
   * otherwise the confirmed order it posted. A sale that has posted nothing yet (#1549: the create only
   * prices and records it) carries the sum of its priced lines when the organization has no tax
   * configuration, and null when it does, because a taxed total is only decided per document.
   */
  total: z.string().nullable(),
})
export type PosSaleListItem = z.infer<typeof PosSaleListItemSchema>

export const PosSaleListSchema = z.object({ items: z.array(PosSaleListItemSchema) })
export type PosSaleList = z.infer<typeof PosSaleListSchema>

export const PosSaleReceiptLineSchema = z.object({
  itemName: z.string().nullable(),
  unitSymbol: z.string().nullable(),
  quantity: z.string(),
  /** Minor units. */
  unitPrice: z.string(),
  discountAmount: z.string(),
  taxRateBps: z.number().int(),
  lineTotal: z.string(),
})

/** Everything the printed receipt shows. Built from the sale's own invoice and payment, so a reprint never changes. */
export const PosSaleReceiptSchema = z.object({
  saleId: id,
  organizationName: z.string(),
  invoiceNumber: z.string(),
  date: z.string(),
  createdAt: timestamp,
  customerName: z.string().nullable(),
  isWalkIn: z.boolean(),
  currency: z.string(),
  lines: z.array(PosSaleReceiptLineSchema),
  subtotal: z.string(),
  discountAmount: z.string(),
  taxAmount: z.string(),
  total: z.string(),
  /** Read by the receipt so a sale with no tax configuration says so instead of showing an empty tax line. */
  taxStatus: PosSaleTaxStatusSchema,
  paymentMethod: PosSalePaymentMethodSchema,
  paymentNumber: z.string().nullable(),
})
export type PosSaleReceipt = z.infer<typeof PosSaleReceiptSchema>
