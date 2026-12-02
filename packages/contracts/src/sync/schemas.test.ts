import { describe, expect, it } from "vitest"
import {
  BootstrapQuerySchema,
  ConfirmAttachmentRequestSchema,
  CustomerPaymentCapturePatchSchema,
  PostMutationsRequestSchema,
  PresignAttachmentRequestSchema,
  PromoteCaptureResponseSchema,
  PullQuerySchema,
  RecoverCaptureResponseSchema,
  ResolveConflictRequestSchema,
  SalesInvoiceCapturePatchSchema,
  StockMovementCapturePatchSchema,
  SyncHealthResponseSchema,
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

  it("accepts a transfer capture with both sides per line (Phase 3)", () => {
    expect(
      StockMovementCapturePatchSchema.safeParse({
        type: "transfer",
        lines: [
          {
            itemId: "0196a000-0000-7000-8000-000000000004",
            warehouseId: "0196a000-0000-7000-8000-000000000006",
            fromLocationId: "0196a000-0000-7000-8000-000000000008",
            toLocationId: "0196a000-0000-7000-8000-000000000009",
            quantity: "1",
          },
        ],
      }).success
    ).toBe(true)
  })

  it("accepts an adjustment capture with a direction (Phase 3)", () => {
    expect(
      StockMovementCapturePatchSchema.safeParse({
        type: "adjustment",
        direction: "loss",
        lines: [
          {
            itemId: "0196a000-0000-7000-8000-000000000004",
            warehouseId: "0196a000-0000-7000-8000-000000000006",
            locationId: "0196a000-0000-7000-8000-000000000008",
            quantity: "1",
          },
        ],
      }).success
    ).toBe(true)
    expect(
      StockMovementCapturePatchSchema.safeParse({
        type: "adjustment",
        direction: "sideways",
        lines: [
          {
            itemId: "0196a000-0000-7000-8000-000000000004",
            warehouseId: "0196a000-0000-7000-8000-000000000006",
            quantity: "1",
          },
        ],
      }).success
    ).toBe(false)
  })
})

describe("Phase 3 — confirm, recover, health", () => {
  it("accepts a confirm request linking an attachment to its parent", () => {
    expect(
      ConfirmAttachmentRequestSchema.safeParse({
        parentEntity: "sales_invoice",
        parentEntityId: "0196a000-0000-7000-8000-000000000012",
      }).success
    ).toBe(true)
  })

  it("accepts a recover response for a stale lease", () => {
    expect(
      RecoverCaptureResponseSchema.safeParse({
        captureId: "0196a000-0000-7000-8000-000000000001",
        entity: "stock_movement",
        status: "FAILED",
        reasonCode: "SYNC_PROMOTION_STALE_LEASE",
      }).success
    ).toBe(true)
  })

  it("accepts a health report with per-status counts and a reconciliation verdict", () => {
    expect(
      SyncHealthResponseSchema.safeParse({
        tenantId: "0196a000-0000-7000-8000-000000000001",
        serverTime: "2026-11-30T10:00:00.000Z",
        capturesByStatus: { CAPTURED: 2, PROMOTED: 1 },
        stalePromotingCount: 0,
        pendingCount: 2,
        failedCount: 0,
        unconfirmedAttachmentCount: 1,
        lastSyncPerDevice: [],
        lastReconciliation: null,
        auditChainEntries: 5,
        auditChainOk: true,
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
