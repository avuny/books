import { z } from "@avuny/zod"
import {
  QUICK_RECEIPT_KEY_MAX_LENGTH,
  QUICK_RECEIPT_KEY_MIN_LENGTH,
  QUICK_RECEIPT_RUN_STATUSES,
  QUICK_RECEIPT_RUN_STEPS,
} from "./quick-receipt-run.js"

export const QuickReceiptRunStatusSchema = z.enum(QUICK_RECEIPT_RUN_STATUSES)
export const QuickReceiptRunStepSchema = z.enum(QUICK_RECEIPT_RUN_STEPS)

/** What the browser sends to start a run. The key is per user intent, not per click. */
export const StartQuickReceiptRunSchema = z
  .object({
    idempotencyKey: z
      .string()
      .min(QUICK_RECEIPT_KEY_MIN_LENGTH)
      .max(QUICK_RECEIPT_KEY_MAX_LENGTH),
    purchaseOrderId: z.string().uuid(),
    /** Organization-local date, YYYY-MM-DD. */
    receiptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    supplierInvoiceNumber: z.string().max(100).nullable(),
    /** Lines to receive, defaulting to the outstanding quantity of every line. */
    lines: z
      .array(
        z.object({
          purchaseOrderLineId: z.string().uuid(),
          quantity: z.string().regex(/^\d+(\.\d{1,6})?$/),
        })
      )
      .min(1),
    /** Pay the bill in the same run, or leave it open for the payment run. */
    payNow: z.boolean(),
    paymentAccountId: z.string().uuid().nullable(),
  })
  .strict()

export type StartQuickReceiptRun = z.infer<typeof StartQuickReceiptRunSchema>

/** The run as the screen reads it. Every document id is nullable until its step finished. */
export const QuickReceiptRunSchema = z.object({
  id: z.string().uuid(),
  status: QuickReceiptRunStatusSchema,
  step: QuickReceiptRunStepSchema.nullable(),
  failedStep: QuickReceiptRunStepSchema.nullable(),
  errorCode: z.string().nullable(),
  purchaseOrderId: z.string().uuid(),
  purchaseReceiptId: z.string().uuid().nullable(),
  vendorBillId: z.string().uuid().nullable(),
  vendorPaymentId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type QuickReceiptRun = z.infer<typeof QuickReceiptRunSchema>
