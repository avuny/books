import { describe, expect, it } from "vitest"
import {
  QuickReceiptRunSchema,
  QuickReceiptRunStatusSchema,
  StartQuickReceiptRunSchema,
} from "./quick-receipt-run.schemas.js"

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const body = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: "quick-receipt-1",
  purchaseOrderId: uuid(1),
  receiptDate: "2026-12-07",
  supplierInvoiceNumber: "SUP-77",
  lines: [{ purchaseOrderLineId: uuid(2), quantity: "10" }],
  payNow: true,
  paymentAccountId: uuid(3),
  ...over,
})

describe("start quick receipt run", () => {
  it("accepts a complete body and a body without the optional values", () => {
    expect(StartQuickReceiptRunSchema.safeParse(body()).success).toBe(true)
    expect(
      StartQuickReceiptRunSchema.safeParse(
        body({ supplierInvoiceNumber: null, paymentAccountId: null, payNow: false })
      ).success
    ).toBe(true)
  })

  it("rejects a key that is too short to be a per-intent key", () => {
    expect(StartQuickReceiptRunSchema.safeParse(body({ idempotencyKey: "short" })).success).toBe(false)
  })

  it("rejects an id that is not a uuid and a date that is not a plain day", () => {
    expect(StartQuickReceiptRunSchema.safeParse(body({ purchaseOrderId: "po-1" })).success).toBe(false)
    expect(StartQuickReceiptRunSchema.safeParse(body({ receiptDate: "07/12/2026" })).success).toBe(false)
    expect(StartQuickReceiptRunSchema.safeParse(body({ receiptDate: "2026-12-07T00:00:00Z" })).success).toBe(false)
  })

  it("rejects a quantity that is not a plain decimal", () => {
    expect(
      StartQuickReceiptRunSchema.safeParse(
        body({ lines: [{ purchaseOrderLineId: uuid(2), quantity: "-1" }] })
      ).success
    ).toBe(false)
    expect(
      StartQuickReceiptRunSchema.safeParse(
        body({ lines: [{ purchaseOrderLineId: uuid(2), quantity: "1e3" }] })
      ).success
    ).toBe(false)
  })

  it("rejects a run with no lines and a body with a field nobody defined", () => {
    expect(StartQuickReceiptRunSchema.safeParse(body({ lines: [] })).success).toBe(false)
    expect(StartQuickReceiptRunSchema.safeParse(body({ payLater: true })).success).toBe(false)
  })
})

describe("run schema", () => {
  it("accepts a run before any step finished and one after the payment", () => {
    const start = {
      id: uuid(1),
      status: "PROCESSING",
      step: null,
      failedStep: null,
      errorCode: null,
      purchaseOrderId: uuid(2),
      purchaseReceiptId: null,
      vendorBillId: null,
      vendorPaymentId: null,
      createdAt: "2026-12-07T00:00:00.000Z",
      updatedAt: "2026-12-07T00:00:00.000Z",
    }
    expect(QuickReceiptRunSchema.safeParse(start).success).toBe(true)
    expect(
      QuickReceiptRunSchema.safeParse({
        ...start,
        status: "COMPLETED",
        step: "PAYMENT_POST",
        purchaseReceiptId: uuid(3),
        vendorBillId: uuid(4),
        vendorPaymentId: uuid(5),
      }).success
    ).toBe(true)
  })

  it("rejects a status the engine never writes", () => {
    expect(QuickReceiptRunStatusSchema.safeParse("CANCELLED").success).toBe(false)
  })
})
