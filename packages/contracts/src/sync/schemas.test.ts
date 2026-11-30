import { describe, expect, it } from "vitest"
import {
  BootstrapQuerySchema,
  CustomerPaymentCapturePatchSchema,
  PostMutationsRequestSchema,
  PresignAttachmentRequestSchema,
  PromoteCaptureResponseSchema,
  PullQuerySchema,
  ResolveConflictRequestSchema,
  SalesInvoiceCapturePatchSchema,
  StockMovementCapturePatchSchema,
  SyncMutationSchema,
} from "./schemas.js"

const mutation = {
  id: "0196a000-0000-7000-8000-000000000001",
  entity: "sales_order",
  entityId: "0196a000-0000-7000-8000-000000000002",
  op: "create",
  patch: { partyId: "0196a000-0000-7000-8000-000000000003" },
  schemaVersion: 1,
}

describe("SyncMutationSchema", () => {
  it("accepts a well-formed outbox entry", () => {
    expect(SyncMutationSchema.safeParse(mutation).success).toBe(true)
  })

  it("rejects an unknown entity", () => {
    expect(
      SyncMutationSchema.safeParse({ ...mutation, entity: "journal_entry" })
        .success
    ).toBe(false)
  })

  it("rejects a missing schemaVersion", () => {
    const { schemaVersion: _dropped, ...rest } = mutation
    expect(SyncMutationSchema.safeParse(rest).success).toBe(false)
  })
})

describe("PostMutationsRequestSchema", () => {
  it("rejects an empty batch", () => {
    expect(PostMutationsRequestSchema.safeParse({ mutations: [] }).success).toBe(
      false
    )
  })
})

describe("capture patches", () => {
  it("accepts an offline invoice capture with a price snapshot", () => {
    const parsed = SalesInvoiceCapturePatchSchema.safeParse({
      salesOrderId: "0196a000-0000-7000-8000-000000000002",
      partyId: "0196a000-0000-7000-8000-000000000003",
      invoiceDate: "2026-11-30",
      lines: [
        {
          itemId: "0196a000-0000-7000-8000-000000000004",
          unitId: "0196a000-0000-7000-8000-000000000005",
          quantity: "2",
          unitPrice: "12500",
          taxRateBps: 1500,
        },
      ],
    })
    expect(parsed.success).toBe(true)
  })

  it("accepts a pending payment capture and rejects a negative amount", () => {
    expect(
      CustomerPaymentCapturePatchSchema.safeParse({
        partyId: "0196a000-0000-7000-8000-000000000003",
        paymentDate: "2026-11-30",
        method: "cash",
        amountMinor: "25000",
      }).success
    ).toBe(true)
    expect(
      CustomerPaymentCapturePatchSchema.safeParse({
        partyId: "0196a000-0000-7000-8000-000000000003",
        paymentDate: "2026-11-30",
        method: "cash",
        amountMinor: "-5",
      }).success
    ).toBe(false)
  })

  it("accepts an append-only stock movement capture", () => {
    expect(
      StockMovementCapturePatchSchema.safeParse({
        type: "sale",
        lines: [
          {
            itemId: "0196a000-0000-7000-8000-000000000004",
            warehouseId: "0196a000-0000-7000-8000-000000000006",
            quantity: "1",
          },
        ],
      }).success
    ).toBe(true)
  })
})

describe("PullQuerySchema", () => {
  it("defaults the pull limit to 500 and caps it", () => {
    expect(PullQuerySchema.parse({}).limit).toBe(500)
    expect(PullQuerySchema.safeParse({ limit: 501 }).success).toBe(false)
  })
})

describe("Phase 2 — promotion, bootstrap, conflicts, attachments", () => {
  it("accepts a promoted-capture response with the posted document id", () => {
    expect(
      PromoteCaptureResponseSchema.safeParse({
        captureId: "0196a000-0000-7000-8000-000000000001",
        entity: "sales_invoice",
        status: "PROMOTED",
        postedDocumentId: "0196a000-0000-7000-8000-000000000002",
        postedNumber: "INV-000001",
      }).success
    ).toBe(true)
    expect(
      PromoteCaptureResponseSchema.safeParse({
        captureId: "0196a000-0000-7000-8000-000000000001",
        entity: "sales_invoice",
        status: "FAILED",
        postedDocumentId: null,
        postedNumber: null,
        reasonCode: "SYNC_PROMOTION_PRICE_MISMATCH",
      }).success
    ).toBe(true)
  })

  it("defaults the bootstrap limit to 500 and caps it", () => {
    expect(BootstrapQuerySchema.parse({}).limit).toBe(500)
    expect(BootstrapQuerySchema.safeParse({ limit: 501 }).success).toBe(false)
  })

  it("accepts keepMine / keepTheirs resolutions; merge carries a patch", () => {
    expect(
      ResolveConflictRequestSchema.safeParse({
        resolutionId: "0196a000-0000-7000-8000-000000000001",
        resolution: "keepMine",
      }).success
    ).toBe(true)
    expect(
      ResolveConflictRequestSchema.safeParse({
        resolutionId: "0196a000-0000-7000-8000-000000000001",
        resolution: "merge",
        patch: { notes: "merged" },
      }).success
    ).toBe(true)
    expect(
      ResolveConflictRequestSchema.safeParse({
        resolutionId: "0196a000-0000-7000-8000-000000000001",
        resolution: "delete",
      }).success
    ).toBe(false)
  })

  it("rejects oversized attachments and non-allow-listed types at the contract", () => {
    expect(
      PresignAttachmentRequestSchema.safeParse({
        fileName: "receipt.pdf",
        contentType: "application/pdf",
        sizeBytes: 10 * 1024 * 1024,
      }).success
    ).toBe(true)
    expect(
      PresignAttachmentRequestSchema.safeParse({
        fileName: "receipt.pdf",
        contentType: "application/pdf",
        sizeBytes: 10 * 1024 * 1024 + 1,
      }).success
    ).toBe(false)
    expect(
      PresignAttachmentRequestSchema.safeParse({
        fileName: "notes.txt",
        contentType: "text/plain",
        sizeBytes: 10,
      }).success
    ).toBe(false)
  })
})
