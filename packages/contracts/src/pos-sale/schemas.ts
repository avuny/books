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

export const PosSaleStatusSchema = z.enum(POS_SALE_STATUSES)
export const PosSaleStepSchema = z.enum(POS_SALE_STEPS)
export const PosSalePaymentMethodSchema = z.enum(POS_SALE_PAYMENT_METHODS)

export const PosSaleLineInputSchema = z.object({
  itemId: id,
  quantity,
  /** Defaults to the item's sales unit. */
  unitId: id.nullish(),
  /** Defaults to the organization's default warehouse location. */
  locationId: id.nullish(),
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
