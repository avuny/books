import { describe, expect, it } from "vitest"
import { SyncErrorCode } from "@avuny/contracts/sync"
import type { SyncChangeLog } from "@avuny/db"
import { createSyncService } from "../sync.service.js"
import {
  createFakeSyncRepository,
  FakeActivityLog,
  FakeDeliveryPort,
  FakeInvoicePort,
  FakePaymentPort,
  FakePermissionChecker,
  FakeQuotaPort,
  FakeReferencePort,
  FakeSalesOrderPort,
  FakeStockPort,
  makeChangeLogRow,
  makeSyncMutation,
  unwrapOk,
} from "../testing.js"

/**
 * Recent on purpose: a payment capture expires 72h after it was taken and the
 * service checks that against the real clock, so a fixed date rots. A capture
 * from 2026-11-30 is EXPIRED today and the whole suite fails (#479).
 */
const CAPTURED_AT = new Date(Date.now() - 5 * 60_000).toISOString()

const ACTOR = "actor-1"
const ORG = "org-1"
const ORDER_CLIENT_ID = "0196a000-0000-7000-8000-000000000002"
const INVOICE_CLIENT_ID = "0196a000-0000-7000-8000-000000000012"
const ITEM_ID = "0196a000-0000-7000-8000-000000000004"
const UNIT_ID = "0196a000-0000-7000-8000-000000000005"
const WAREHOUSE_ID = "0196a000-0000-7000-8000-000000000006"
const LOCATION_ID = "0196a000-0000-7000-8000-000000000008"

function setup(initialChanges: SyncChangeLog[] = []) {
  const repository = createFakeSyncRepository(initialChanges)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const salesOrders = new FakeSalesOrderPort()
  const references = new FakeReferencePort()
  const deliveries = new FakeDeliveryPort()
  const invoices = new FakeInvoicePort()
  const payments = new FakePaymentPort()
  const stock = new FakeStockPort()
  const quota = new FakeQuotaPort()
  const service = createSyncService({
    repository,
    permissions,
    activityLog,
    salesOrders,
    references,
    deliveries,
    invoices,
    payments,
    stock,
    quota,
  })
  return {
    service,
    repository,
    permissions,
    activityLog,
    salesOrders,
    references,
    deliveries,
    invoices,
    payments,
    stock,
    quota,
  }
}

/** A synced DRAFT order the invoice capture belongs to (client id → server-order-1). */
const orderChange = () =>
  makeChangeLogRow({
    changeId: 1,
    entity: "sales_order",
    entityId: "server-order-1",
    clientEntityId: ORDER_CLIENT_ID,
    serverEntityId: "server-order-1",
    version: 1,
  })

const invoiceCapture = (overrides = {}) =>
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
      capturedAt: CAPTURED_AT,
    },
    ...overrides,
  })

async function captureInvoice(t: ReturnType<typeof setup>) {
  const replayed = await t.service.postMutations(ACTOR, ORG, {
    mutations: [invoiceCapture()],
  })
  expect(unwrapOk(replayed).results[0]!.status).toBe("applied")
  const capture = await t.repository.findCapture(
    ORG,
    "sales_invoice",
    INVOICE_CLIENT_ID
  )
  expect(capture).not.toBeNull()
  return capture!
}

describe("sync service — promoteCapture (invoice)", () => {
  it("promotes a captured invoice: confirm → delivery → invoice, and flips the capture to PROMOTED", async () => {
    const t = setup([orderChange()])
    const capture = await captureInvoice(t)
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(result.success).toBe(true)
    const data = unwrapOk(result)
    expect(data.status).toBe("PROMOTED")
    expect(data.postedDocumentId).toBe("invoice-1")
    expect(data.postedNumber).toBe("INV-000001")
    const after = await t.repository.findCaptureById(ORG, capture.id)
    expect(after?.status).toBe("PROMOTED")
    expect(after?.postedDocumentId).toBe("invoice-1")
    // The posted invoice is on the change feed (client id → server id remap for the payment step).
    expect(
      t.repository.changes.some(
        (c) => c.entity === "sales_invoice" && c.serverEntityId === "invoice-1"
      )
    ).toBe(true)
  })

  it("replay of a PROMOTED capture returns the original posting id (no second delivery/invoice)", async () => {
    const t = setup([orderChange()])
    const capture = await captureInvoice(t)
    await t.service.promoteCapture(ACTOR, ORG, capture.id)
    const again = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(again).status).toBe("PROMOTED")
    expect(unwrapOk(again).postedDocumentId).toBe("invoice-1")
    expect(t.deliveries.created).toHaveLength(1)
  })

  it("counts exactly one pos_sale unit when the invoice capture promotes, dated at the receipt time", async () => {
    const t = setup([orderChange()])
    const capture = await captureInvoice(t)
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    // One unit, for the capture (the sale document), dated at the
    // device receipt time from the patch — not at the sync time.
    expect(t.quota.calls).toHaveLength(1)
    expect(t.quota.calls[0]).toEqual({
      orgId: ORG,
      documentId: capture.id,
      createdAt: new Date(CAPTURED_AT),
    })
    // The generated invoice consumes no sales-invoice quota of its own.
    expect(t.invoices.createOpts).toEqual([{ skipQuota: true }])
  })

  it("replay of a PROMOTED capture counts nothing more", async () => {
    const t = setup([orderChange()])
    const capture = await captureInvoice(t)
    await t.service.promoteCapture(ACTOR, ORG, capture.id)
    await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(t.quota.calls).toHaveLength(1)
  })

  it("a finalized sale is never rejected when the org is over its POS quota", async () => {
    const t = setup([orderChange()])
    // Over the monthly limit already (allowOverage: true in the wiring).
    t.quota.result = { ok: true, duplicate: false, overLimit: true, used: 201 }
    const capture = await captureInvoice(t)
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    expect(unwrapOk(result).postedDocumentId).toBe("invoice-1")
    expect(t.quota.calls).toHaveLength(1)
  })

  it("a quota refusal fails the promotion visibly and leaves the capture un-promoted (retryable)", async () => {
    const t = setup([orderChange()])
    // Defensive branch only: with allowOverage: true the real
    // service cannot refuse. A miswired port must still fail loud,
    // never silently skip the count.
    t.quota.result = { ok: false, limit: 200, used: 200 }
    const capture = await captureInvoice(t)
    await expect(
      t.service.promoteCapture(ACTOR, ORG, capture.id)
    ).rejects.toThrow()
    const after = await t.repository.findCaptureById(ORG, capture.id)
    expect(after?.status).toBe("PROMOTING")
    expect(after?.postedDocumentId).toBeNull()
  })

  it("price mismatch fails visibly and never re-prices silently (no delivery created)", async () => {
    const t = setup([orderChange()])
    const replayed = await t.service.postMutations(ACTOR, ORG, {
      mutations: [
        invoiceCapture({
          patch: {
            salesOrderId: ORDER_CLIENT_ID,
            partyId: "0196a000-0000-7000-8000-000000000003",
            invoiceDate: "2026-11-30",
            lines: [
              {
                itemId: ITEM_ID,
                warehouseId: WAREHOUSE_ID,
                unitId: UNIT_ID,
                quantity: "2",
                unitPrice: "13000",
                taxRateBps: 1500,
              },
            ],
          },
        }),
      ],
    })
    expect(unwrapOk(replayed).results[0]!.status).toBe("applied")
    const capture = (await t.repository.findCapture(
      ORG,
      "sales_invoice",
      INVOICE_CLIENT_ID
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("FAILED")
    expect(unwrapOk(result).reasonCode).toBe(
      SyncErrorCode.SYNC_PROMOTION_PRICE_MISMATCH
    )
    expect(t.deliveries.created).toHaveLength(0)
    const after = await t.repository.findCaptureById(ORG, capture.id)
    expect(after?.status).toBe("FAILED")
    expect(after?.promotionErrorCode).toBe(
      SyncErrorCode.SYNC_PROMOTION_PRICE_MISMATCH
    )
  })

  it("fails when the sales order has not synced yet (invoice-first ordering is visible, not invented)", async () => {
    const t = setup()
    const capture = await captureInvoice(t)
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("FAILED")
    expect(unwrapOk(result).reasonCode).toBe(
      SyncErrorCode.SYNC_ENTITY_NOT_FOUND
    )
  })

  it("returns 404 for an unknown capture id", async () => {
    const t = setup()
    const result = await t.service.promoteCapture(
      ACTOR,
      ORG,
      "0196a000-0000-7000-8000-000000000099"
    )
    expect(result.success).toBe(false)
    if (!result.success)
      expect(result.error).toBe(SyncErrorCode.SYNC_CAPTURE_NOT_FOUND)
  })
})

describe("sync service — promoteCapture (payment)", () => {
  const paymentCapture = (patchOverrides = {}) =>
    makeSyncMutation({
      id: "0196a000-0000-7000-8000-000000000021",
      entity: "customer_payment",
      entityId: "0196a000-0000-7000-8000-000000000022",
      patch: {
        partyId: "0196a000-0000-7000-8000-000000000003",
        salesInvoiceId: INVOICE_CLIENT_ID,
        paymentDate: "2026-11-30",
        method: "cash",
        amountMinor: "25000",
        capturedAt: CAPTURED_AT,
        ...patchOverrides,
      },
    })

  it("fails while the invoice is not posted yet (invoice-first)", async () => {
    const t = setup([orderChange()])
    await t.service.postMutations(ACTOR, ORG, { mutations: [paymentCapture()] })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("FAILED")
    expect(unwrapOk(result).reasonCode).toBe(
      SyncErrorCode.SYNC_ENTITY_NOT_FOUND
    )
  })

  it("promotes the payment after the invoice is posted", async () => {
    const t = setup([orderChange()])
    const invoice = await captureInvoice(t)
    await t.service.promoteCapture(ACTOR, ORG, invoice.id)
    await t.service.postMutations(ACTOR, ORG, { mutations: [paymentCapture()] })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    expect(unwrapOk(result).postedDocumentId).toBe("payment-1")
    expect(unwrapOk(result).postedNumber).toBe("CP-000001")
  })

  it("the payment of an offline sale consumes no quota of its own — the sale counted once as pos_sale", async () => {
    const t = setup([orderChange()])
    const invoice = await captureInvoice(t)
    await t.service.promoteCapture(ACTOR, ORG, invoice.id)
    expect(t.quota.calls).toHaveLength(1)
    await t.service.postMutations(ACTOR, ORG, { mutations: [paymentCapture()] })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    // No second consume (the payment is part of the same sale), and
    // the generated payment skipped its own customer-payment quota.
    expect(t.quota.calls).toHaveLength(1)
    expect(t.payments.createOpts).toEqual([{ skipQuota: true }])
  })

  it("promotes the payment for an ordinary online-created POSTED invoice (no change_log row)", async () => {
    const t = setup([orderChange()])
    // The invoice exists on the server (created online) but was never
    // synced, so there is no change_log row for it — resolveServerId
    // misses and the InvoicePort.get fallback must find it.
    const ONLINE_INVOICE_ID = "0196a000-0000-7000-8000-000000000031"
    t.invoices.getResult = {
      success: true,
      data: {
        id: ONLINE_INVOICE_ID,
        number: "INV-000042",
        status: "POSTED",
        notes: null,
        salesOrderId: "server-order-1",
      },
      msg: "ok",
    } as never
    await t.service.postMutations(ACTOR, ORG, {
      mutations: [paymentCapture({ salesInvoiceId: ONLINE_INVOICE_ID })],
    })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    expect(unwrapOk(result).postedDocumentId).toBe("payment-1")
    expect(unwrapOk(result).postedNumber).toBe("CP-000001")
  })

  it("still fails visibly when the online-created invoice is DRAFT", async () => {
    const t = setup([orderChange()])
    const ONLINE_INVOICE_ID = "0196a000-0000-7000-8000-000000000031"
    t.invoices.getResult = {
      success: true,
      data: {
        id: ONLINE_INVOICE_ID,
        number: "INV-000042",
        status: "DRAFT",
        notes: null,
        salesOrderId: "server-order-1",
      },
      msg: "ok",
    } as never
    await t.service.postMutations(ACTOR, ORG, {
      mutations: [paymentCapture({ salesInvoiceId: ONLINE_INVOICE_ID })],
    })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("FAILED")
    expect(unwrapOk(result).reasonCode).toBe(
      SyncErrorCode.SYNC_ENTITY_NOT_FOUND
    )
  })

  it("a standalone payment against an online invoice consumes its own customer-payment quota", async () => {
    const t = setup([orderChange()])
    const ONLINE_INVOICE_ID = "0196a000-0000-7000-8000-000000000031"
    t.invoices.getResult = {
      success: true,
      data: {
        id: ONLINE_INVOICE_ID,
        number: "INV-000042",
        status: "POSTED",
        notes: null,
        salesOrderId: "server-order-1",
      },
      msg: "ok",
    } as never
    await t.service.postMutations(ACTOR, ORG, {
      mutations: [paymentCapture({ salesInvoiceId: ONLINE_INVOICE_ID })],
    })
    const capture = (await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    // No pos_sale unit (no offline sale here), and the payment did
    // NOT skip its own quota — it is an independent document.
    expect(t.quota.calls).toHaveLength(0)
    expect(t.payments.createOpts[0]?.skipQuota).toBeUndefined()
  })
})

describe("sync service — promoteCapture (stock)", () => {
  const stockCapture = (overrides = {}) =>
    makeSyncMutation({
      id: "0196a000-0000-7000-8000-000000000041",
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      patch: {
        type: "sale",
        lines: [
          {
            itemId: ITEM_ID,
            warehouseId: WAREHOUSE_ID,
            locationId: LOCATION_ID,
            quantity: "1",
          },
        ],
      },
      ...overrides,
    })

  it("posts a sale capture through the stock engine with the capture as its source (single transaction)", async () => {
    const t = setup()
    await t.service.postMutations(ACTOR, ORG, { mutations: [stockCapture()] })
    const capture = (await t.repository.findCapture(
      ORG,
      "stock_movement",
      "0196a000-0000-7000-8000-000000000042"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    expect(unwrapOk(result).postedDocumentId).toBe("movement-1")
    expect(t.stock.posted).toHaveLength(1)
    const posted = t.stock.posted[0] as {
      type: string
      sourceType: string
      sourceId: string
      lines: { fromLocationId: string | null; toLocationId: string | null }[]
    }
    expect(posted.type).toBe("sale")
    expect(posted.sourceType).toBe("sync_capture")
    expect(posted.sourceId).toBe(capture.id)
    expect(posted.lines[0]!.fromLocationId).toBe(LOCATION_ID)
    expect(posted.lines[0]!.toLocationId).toBeNull()
  })

  it("refuses transfer and adjustment captures that carry no sides / direction (Phase 3: the schema now carries them, so a capture without them is a validation failure, not 'unsupported')", async () => {
    const t = setup()
    for (const type of ["transfer", "adjustment"]) {
      await t.service.postMutations(ACTOR, ORG, {
        mutations: [
          stockCapture({
            id: `0196a000-0000-7000-8000-00000000005${type === "transfer" ? "1" : "2"}`,
            entityId: `0196a000-0000-7000-8000-00000000006${type === "transfer" ? "1" : "2"}`,
            patch: {
              type,
              lines: [
                {
                  itemId: ITEM_ID,
                  warehouseId: WAREHOUSE_ID,
                  locationId: LOCATION_ID,
                  quantity: "1",
                },
              ],
            },
          }),
        ],
      })
    }
    const captures = await t.repository.listPendingCaptures(ORG, 10)
    expect(captures).toHaveLength(2)
    for (const capture of captures) {
      const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
      expect(unwrapOk(result).status).toBe("FAILED")
      expect(unwrapOk(result).reasonCode).toBe(
        SyncErrorCode.SYNC_VALIDATION_FAILED
      )
    }
    expect(t.stock.posted).toHaveLength(0)
  })

  it("promotes a transfer capture when both sides are carried per line", async () => {
    const t = setup()
    const toLocation = "0196a000-0000-7000-8000-000000000009"
    await t.service.postMutations(ACTOR, ORG, {
      mutations: [
        stockCapture({
          patch: {
            type: "transfer",
            lines: [
              {
                itemId: ITEM_ID,
                warehouseId: WAREHOUSE_ID,
                fromLocationId: LOCATION_ID,
                toLocationId: toLocation,
                quantity: "1",
              },
            ],
          },
        }),
      ],
    })
    const capture = (await t.repository.findCapture(
      ORG,
      "stock_movement",
      "0196a000-0000-7000-8000-000000000042"
    ))!
    const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
    expect(unwrapOk(result).status).toBe("PROMOTED")
    expect(t.stock.posted).toHaveLength(1)
    const posted = t.stock.posted[0] as {
      type: string
      lines: { fromLocationId: string | null; toLocationId: string | null }[]
    }
    expect(posted.type).toBe("transfer")
    expect(posted.lines[0]!.fromLocationId).toBe(LOCATION_ID)
    expect(posted.lines[0]!.toLocationId).toBe(toLocation)
  })

  it("promotes adjustment captures by direction (gain = to-side, loss = from-side)", async () => {
    for (const [direction, side] of [
      ["gain", "toLocationId"],
      ["loss", "fromLocationId"],
    ] as const) {
      const t = setup()
      await t.service.postMutations(ACTOR, ORG, {
        mutations: [
          stockCapture({
            patch: {
              type: "adjustment",
              direction,
              lines: [
                {
                  itemId: ITEM_ID,
                  warehouseId: WAREHOUSE_ID,
                  locationId: LOCATION_ID,
                  quantity: "1",
                },
              ],
            },
          }),
        ],
      })
      const capture = (await t.repository.findCapture(
        ORG,
        "stock_movement",
        "0196a000-0000-7000-8000-000000000042"
      ))!
      const result = await t.service.promoteCapture(ACTOR, ORG, capture.id)
      expect(unwrapOk(result).status).toBe("PROMOTED")
      const posted = t.stock.posted[0] as {
        type: string
        lines: { fromLocationId: string | null; toLocationId: string | null }[]
      }
      expect(posted.type).toBe("adjustment")
      expect(posted.lines[0]![side]).toBe(LOCATION_ID)
      expect(
        posted.lines[0]![
          side === "toLocationId" ? "fromLocationId" : "toLocationId"
        ]
      ).toBeNull()
    }
  })
})

describe("sync service — bootstrap", () => {
  it("returns the full snapshot from the beginning and never 410s", async () => {
    const t = setup([
      makeChangeLogRow({ changeId: 1, version: 1 }),
      makeChangeLogRow({ changeId: 2, version: 1, entityId: "server-order-2" }),
    ])
    await t.repository.insertTombstone({
      orgId: ORG,
      entity: "sales_order",
      entityId: "server-order-1",
      changeId: 2,
    })
    const result = await t.service.bootstrap(
      ACTOR,
      ORG,
      ACTOR,
      "device-1",
      null,
      500
    )
    expect(result.success).toBe(true)
    expect(unwrapOk(result).changes).toHaveLength(2)
    expect(unwrapOk(result).checkpoint).toBe("2")
    expect(unwrapOk(result).hasMore).toBe(false)
    expect(unwrapOk(result).counts).toEqual({ sales_order: 2 })
    expect(unwrapOk(result).pendingCount).toBe(0)
  })
})

describe("sync service — conflicts", () => {
  async function openConflict(t: ReturnType<typeof setup>) {
    const update = makeSyncMutation({
      op: "update",
      baseVersion: 1,
      patch: { notes: "x" },
    })
    const replayed = await t.service.postMutations(ACTOR, ORG, {
      mutations: [update],
    })
    expect(unwrapOk(replayed).results[0]!.reasonCode).toBe(
      SyncErrorCode.SYNC_VERSION_CONFLICT
    )
    return update.id
  }

  it("shows the server row, the phone patch and the field-level diff", async () => {
    const t = setup([makeChangeLogRow({ changeId: 1, version: 2 })])
    const mutationId = await openConflict(t)
    const result = await t.service.getConflict(ACTOR, ORG, mutationId)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).status).toBe("open")
    expect(unwrapOk(result).serverVersion).toBe(2)
    expect(unwrapOk(result).baseVersion).toBe(1)
    expect(unwrapOk(result).clientPatch).toEqual({ notes: "x" })
    expect(unwrapOk(result).changedFields).toContain("notes")
    expect(unwrapOk(result).serverData).toEqual({ id: "server-order-1" })
  })

  it("keepTheirs resolves without a write, and a replay returns duplicate", async () => {
    const t = setup([makeChangeLogRow({ changeId: 1, version: 2 })])
    const mutationId = await openConflict(t)
    const resolutionId = "0196a000-0000-7000-8000-000000000051"
    const first = await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId,
      resolution: "keepTheirs",
    })
    expect(unwrapOk(first).status).toBe("resolved")
    const again = await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId,
      resolution: "keepTheirs",
    })
    expect(unwrapOk(again).status).toBe("duplicate")
    const after = await t.service.getConflict(ACTOR, ORG, mutationId)
    expect(unwrapOk(after).status).toBe("resolved")
  })

  it("keepMine re-applies the mutation at the server version", async () => {
    const t = setup([makeChangeLogRow({ changeId: 1, version: 2 })])
    const mutationId = await openConflict(t)
    const result = await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId: "0196a000-0000-7000-8000-000000000052",
      resolution: "keepMine",
    })
    expect(unwrapOk(result).status).toBe("resolved")
    expect(unwrapOk(result).result?.status).toBe("applied")
    expect(unwrapOk(result).result?.serverVersion).toBe(3)
  })

  it("a second, different resolution is already-resolved (409)", async () => {
    const t = setup([makeChangeLogRow({ changeId: 1, version: 2 })])
    const mutationId = await openConflict(t)
    await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId: "0196a000-0000-7000-8000-000000000053",
      resolution: "keepTheirs",
    })
    const second = await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId: "0196a000-0000-7000-8000-000000000054",
      resolution: "keepTheirs",
    })
    expect(second.success).toBe(false)
    if (!second.success)
      expect(second.error).toBe(SyncErrorCode.SYNC_CONFLICT_ALREADY_RESOLVED)
  })

  it("merge without a patch is a validation failure", async () => {
    const t = setup([makeChangeLogRow({ changeId: 1, version: 2 })])
    const mutationId = await openConflict(t)
    const result = await t.service.resolveConflict(ACTOR, ORG, mutationId, {
      resolutionId: "0196a000-0000-7000-8000-000000000055",
      resolution: "merge",
    })
    expect(result.success).toBe(false)
    if (!result.success)
      expect(result.error).toBe(SyncErrorCode.SYNC_VALIDATION_FAILED)
  })

  it("getConflict on a mutation that never conflicted is 404", async () => {
    const t = setup()
    const result = await t.service.getConflict(
      ACTOR,
      ORG,
      "0196a000-0000-7000-8000-000000000001"
    )
    expect(result.success).toBe(false)
    if (!result.success)
      expect(result.error).toBe(SyncErrorCode.SYNC_CONFLICT_NOT_FOUND)
  })
})

describe("sync service — presignAttachment", () => {
  it("fails visibly when storage is not configured on this server", async () => {
    const t = setup()
    const result = await t.service.presignAttachment(ACTOR, ORG, {
      fileName: "receipt.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error).toBe(SyncErrorCode.SYNC_ATTACHMENT_NOT_CONFIGURED)
    }
  })
})
