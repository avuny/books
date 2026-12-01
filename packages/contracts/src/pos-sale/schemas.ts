import { z } from "@avuny/zod"
import { UNIT_QUANTITY_PATTERN } from "../unit/constants.js"
import {
  POS_SALE_IDEMPOTENCY_KEY_MAX_LENGTH,
  POS_SALE_IDEMPOTENCY_KEY_MIN_LENGTH,
  POS_SALE_MAX_LINES,
  POS_SALE_PAYMENT_METHODS,
  POS_SALE_STATUSES,
  POS_SALE_STEPS,
} from "./constants.js"

const id = z.string().uuid()
const timestamp = z.string().datetime()
const quantity = z.string().trim().regex(UNIT_QUANTITY_PATTERN, "Invalid quantity")
/** Integer minor units as a string (never a decimal). */
const minorAmount = z.string().trim().regex(/^\d{1,18}$/, "Invalid amount")

export const PosSaleStatusSchema = z.enum(POS_SALE_STATUSES)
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
  createdBy: id.nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})
export type PosSale = z.infer<typeof PosSaleSchema>
