import { describe, expect, it } from "vitest"
import { SyncErrorCode } from "@avuny/contracts/sync"
import { createSyncService } from "../sync.service.js"
import {
  createFakeSyncRepository,
  FakeActivityLog,
  FakeDeliveryPort,
  FakeInvoicePort,
  FakePaymentPort,
  FakePeriodPort,
  FakePermissionChecker,
  FakeReferencePort,
  FakeSalesOrderPort,
  FakeStockPort,
  makeChangeLogRow,
  makeSyncMutation,
  unwrapOk,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"
const ORDER_CLIENT_ID = "0196a000-0000-7000-8000-000000000002"
const INVOICE_CLIENT_ID = "0196a000-0000-7000-8000-000000000012"
const ITEM_ID = "0196a000-0000-7000-8000-000000000004"
const UNIT_ID = "0196a000-0000-7000-8000-000000000005"
const WAREHOUSE_ID = "0196a000-0000-7000-8000-000000000006"
const LOCATION_ID = "0196a000-0000-7000-8000-000000000008"

function setup(periods?: FakePeriodPort) {
  const repository = createFakeSyncRepository()
  const service = createSyncService({
    repository,
    permissions: new FakePermissionChecker(true),
    activityLog: new FakeActivityLog(),
    salesOrders: new FakeSalesOrderPort(),
    references: new FakeReferencePort(),
    deliveries: new FakeDeliveryPort(),
    invoices: new FakeInvoicePort(),
    payments: new FakePaymentPort(),
    stock: new FakeStockPort(),
    ...(periods ? { periods } : {}),
  })
  return { service, repository }
}

async function stockCaptureId(
  t: ReturnType<typeof setup>,
  patch: Record<string, unknown>
): Promise<string> {
  await t.service.postMutations(ACTOR, ORG, {
    mutations: [
      makeSyncMutation({
        id: "0196a000-0000-7000-8000-000000000041",
        entity: "stock_movement",
        entityId: "0196a000-0000-7000-8000-000000000042",
        patch,
      }),
    ],
  })
  const capture = await t.repository.findCapture(
    ORG,
    "stock_movement",
    "0196a000-0000-7000-8000-000000000042"
  )
  expect(capture).not.toBeNull()
  return capture!.id
}

describe("sync promotion — lease (Phase 3)", () => {
  it("refuses a second concurrent promote of the same capture (IN_FLIGHT, 409)", async () => {
    const t = setup()
    const captureId = await stockCaptureId(t, {
      type: "sale",
      lines: [{ itemId: ITEM_ID, warehouseId: WAREHOUSE_ID, locationId: LOCATION_ID, quantity: "1" }],
    })
    // Another worker already holds the lease.
    const claimed = await t.repository.claimPromotion(ORG, captureId, 900)
    expect(claimed).not.toBeNull()
    expect(claimed!.status).toBe("PROMOTING")
    const result = await t.service.promoteCapture(ACTOR, ORG, captureId)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_PROMOTION_IN_FLIGHT)
    // The first holder's promote is the one that posts — nothing double-posted here.
    const row = await t.repository.findCaptureById(ORG, captureId)
    expect(row!.status).toBe("PROMOTING")
  })

  it("recovers a stale lease back to FAILED so the capture can be retried", async () => {
    const t = setup()
    const captureId = await stockCaptureId(t, {
      type: "sale",
      lines: [{ itemId: ITEM_ID, warehouseId: WAREHOUSE_ID, locationId: LOCATION_ID, quantity: "1" }],
    })
    await t.repository.claimPromotion(ORG, captureId, 900)
    // The lease lapses (crashed worker): move it into the past.
    const row = t.repository.captures.get(
      `${ORG}:stock_movement:0196a000-0000-7000-8000-000000000042`
    )!
    row.promotionLeaseExpiresAt = new Date(Date.now() - 1000)
    // A live-lease check would refuse; a stale lease recovers.
    const recovered = await t.service.recoverCapture(ACTOR, ORG, captureId)
    expect(recovered.success).toBe(true)
    expect(unwrapOk(recovered).status).toBe("FAILED")
    expect(unwrapOk(recovered).reasonCode).toBe(SyncErrorCode.SYNC_PROMOTION_STALE_LEASE)
    // And the retry now promotes exactly once.
    const retry = await t.service.promoteCapture(ACTOR, ORG, captureId)
    expect(unwrapOk(retry).status).toBe("PROMOTED")
    expect(unwrapOk(retry).postedDocumentId).toBe("movement-1")
  })

  it("refuses to recover a live lease (IN_FLIGHT)", async () => {
    const t = setup()
    const captureId = await stockCaptureId(t, {
      type: "sale",
      lines: [{ itemId: ITEM_ID, warehouseId: WAREHOUSE_ID, locationId: LOCATION_ID, quantity: "1" }],
    })
    await t.repository.claimPromotion(ORG, captureId, 900)
    const result = await t.service.recoverCapture(ACTOR, ORG, captureId)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_PROMOTION_IN_FLIGHT)
  })

  it("recover on a capture that holds no lease returns its status unchanged", async () => {
    const t = setup()
    const captureId = await stockCaptureId(t, {
      type: "sale",
      lines: [{ itemId: ITEM_ID, warehouseId: WAREHOUSE_ID, locationId: LOCATION_ID, quantity: "1" }],
    })
    const result = await t.service.recoverCapture(ACTOR, ORG, captureId)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).status).toBe("CAPTURED")
  })
})

describe("sync promotion — fiscal-period pre-check (Phase 3)", () => {
  const invoiceMutation = () =>
    makeSyncMutation({
      id: "0196a000-0000-7000-8000-000000000011",
      entity: "sales_invoice",
      entityId: INVOICE_CLIENT_ID,
      patch: {
        salesOrderId: ORDER_CLIENT_ID,
        partyId: "0196a000-0000-7000-8000-000000000003",
        invoiceDate: "2026-11-30",
        lines: [
          {
            itemId: ITEM_ID,
            warehouseId: WAREHOUSE_ID,
            locationId: LOCATION_ID,
            unitId: UNIT_ID,
            quantity: "2",
            unitPrice: "12500",
            taxRateBps: 1500,
          },
        ],
      },
    })

  it("fails an invoice capture early with SYNC_PERIOD_CLOSED and creates nothing", async () => {
    const periods = new FakePeriodPort()
    periods.close("2026-11-30")
    const repository = createFakeSyncRepository([
      makeChangeLogRow({
        changeId: 1,
        entity: "sales_order",
        entityId: "server-order-1",
        clientEntityId: ORDER_CLIENT_ID,
        serverEntityId: "server-order-1",
        version: 1,
      }),
    ])
    const deliveries = new FakeDeliveryPort()
    const service = createSyncService({
      repository,
      permissions: new FakePermissionChecker(true),
      activityLog: new FakeActivityLog(),
      salesOrders: new FakeSalesOrderPort(),
      references: new FakeReferencePort(),
      deliveries,
      invoices: new FakeInvoicePort(),
      payments: new FakePaymentPort(),
      stock: new FakeStockPort(),
      periods,
    })
    await service.postMutations(ACTOR, ORG, { mutations: [invoiceMutation()] })
    const capture = (await repository.findCapture(ORG, "sales_invoice", INVOICE_CLIENT_ID))!
    const result = await service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("FAILED")
    expect(unwrapOk(result).reasonCode).toBe(SyncErrorCode.SYNC_PERIOD_CLOSED)
    // Early failure: no delivery was created, no DRAFT left behind.
    expect(deliveries.created).toHaveLength(0)
  })

  it("promotes normally when the period is open", async () => {
    const periods = new FakePeriodPort()
    const repository = createFakeSyncRepository([
      makeChangeLogRow({
        changeId: 1,
        entity: "sales_order",
        entityId: "server-order-1",
        clientEntityId: ORDER_CLIENT_ID,
        serverEntityId: "server-order-1",
        version: 1,
      }),
    ])
    const service = createSyncService({
      repository,
      permissions: new FakePermissionChecker(true),
      activityLog: new FakeActivityLog(),
      salesOrders: new FakeSalesOrderPort(),
      references: new FakeReferencePort(),
      deliveries: new FakeDeliveryPort(),
      invoices: new FakeInvoicePort(),
      payments: new FakePaymentPort(),
      stock: new FakeStockPort(),
      periods,
    })
    await service.postMutations(ACTOR, ORG, { mutations: [invoiceMutation()] })
    const capture = (await repository.findCapture(ORG, "sales_invoice", INVOICE_CLIENT_ID))!
    const result = await service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
  })
})
