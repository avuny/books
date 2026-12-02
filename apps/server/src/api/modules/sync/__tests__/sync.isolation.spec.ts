import { describe, expect, it } from "vitest"
import { SyncErrorCode } from "@avuny/contracts/sync"
import { createSyncService } from "../sync.service.js"
import {
  createFakeSyncRepository,
  FakeActivityLog,
  FakeDeliveryPort,
  FakeInvoicePort,
  FakePaymentPort,
  FakePermissionChecker,
  FakeReferencePort,
  FakeSalesOrderPort,
  FakeStockPort,
  makeChangeLogRow,
  makeSyncMutation,
  unwrapOk,
} from "../testing.js"

/**
 * Cross-tenant sync isolation (Phase 3).
 *
 * What this proves: every sync read/write is scoped by `org_id`
 * in the service/repository — a caller in org-2 sees nothing of
 * org-1's change feed, captures, conflicts, attachments or health,
 * and addressing org-1 ids from org-2 fails instead of leaking.
 *
 * What this does NOT prove: Row Level Security. No RLS policy
 * exists in this repo (no ROW LEVEL SECURITY / CREATE POLICY in
 * any migration, verified 2026-11-30) and none is enabled by
 * migration 0068 — tenant isolation is service-level `org_id`
 * scoping only. The opt-in policies in
 * packages/db/drizzle/rls/sync_rls.sql are NOT applied by any
 * migration and must not be cited as protection until they are
 * enabled AND the app sets `app.org_id` on every connection
 * (see SPEC §10). Do not claim RLS protects sync.
 */
const ACTOR = "actor-1"
const ORG_1 = "org-1"
const ORG_2 = "org-2"

function setup() {
  const repository = createFakeSyncRepository([
    makeChangeLogRow({
      changeId: 1,
      orgId: ORG_1,
      entity: "sales_order",
      entityId: "server-order-1",
      clientEntityId: "0196a000-0000-7000-8000-000000000002",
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
  })
  return { service, repository }
}

describe("sync isolation — cross-tenant reads return nothing", () => {
  it("pull from another tenant sees none of the first tenant's changes", async () => {
    const t = setup()
    const result = await t.service.pull(ACTOR, ORG_2, ACTOR, "device-1", null, 500)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).changes).toHaveLength(0)
  })

  it("bootstrap from another tenant excludes the first tenant's rows", async () => {
    const t = setup()
    const result = await t.service.bootstrap(ACTOR, ORG_2, ACTOR, "device-1", null, 500)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).changes).toHaveLength(0)
    expect(unwrapOk(result).counts).toEqual({})
  })

  it("health from another tenant shows zero captures, not the first tenant's", async () => {
    const t = setup()
    await t.repository.insertCapture({
      orgId: ORG_1,
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      status: "CAPTURED",
      payload: { type: "sale", lines: [] },
      expiresAt: null,
    })
    const result = await t.service.getSyncHealth(ACTOR, ORG_2)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).capturesByStatus).toEqual({})
    expect(unwrapOk(result).pendingCount).toBe(0)
    const own = await t.service.getSyncHealth(ACTOR, ORG_1)
    expect(unwrapOk(own).pendingCount).toBe(1)
  })

  it("status from another tenant sees no pending captures", async () => {
    const t = setup()
    await t.repository.insertCapture({
      orgId: ORG_1,
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      status: "CAPTURED",
      payload: { type: "sale", lines: [] },
      expiresAt: null,
    })
    const result = await t.service.getStatus(ACTOR, ORG_2, ACTOR, "device-1")
    expect(result.success).toBe(true)
    expect(unwrapOk(result).pendingCount).toBe(0)
  })
})

describe("sync isolation — cross-tenant writes fail, never leak", () => {
  it("promote with another tenant's capture id is not-found", async () => {
    const t = setup()
    const capture = await t.repository.insertCapture({
      orgId: ORG_1,
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      status: "CAPTURED",
      payload: { type: "sale", lines: [] },
      expiresAt: null,
    })
    const result = await t.service.promoteCapture(ACTOR, ORG_2, capture.id)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_CAPTURE_NOT_FOUND)
    const row = await t.repository.findCaptureById(ORG_1, capture.id)
    expect(row!.status).toBe("CAPTURED")
  })

  it("recover with another tenant's capture id is not-found", async () => {
    const t = setup()
    const capture = await t.repository.insertCapture({
      orgId: ORG_1,
      entity: "stock_movement",
      entityId: "0196a000-0000-7000-8000-000000000042",
      status: "CAPTURED",
      payload: { type: "sale", lines: [] },
      expiresAt: null,
    })
    const result = await t.service.recoverCapture(ACTOR, ORG_2, capture.id)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_CAPTURE_NOT_FOUND)
  })

  it("an update mutation addressing another tenant's server row fails (no cross-tenant remap)", async () => {
    const t = setup()
    const update = makeSyncMutation({
      op: "update",
      baseVersion: 1,
      patch: { notes: "forged" },
    })
    const result = await t.service.postMutations(ACTOR, ORG_2, { mutations: [update] })
    expect(result.success).toBe(true)
    // The org-1 change_log row is invisible from org-2, so the
    // update cannot resolve its server id — it fails, it does not
    // touch org-1's order.
    expect(unwrapOk(result).results[0]!.status).toBe("failed")
    expect(unwrapOk(result).results[0]!.reasonCode).toBe(SyncErrorCode.SYNC_ENTITY_NOT_FOUND)
  })

  it("getConflict with another tenant's mutation id is not-found", async () => {
    // A real conflict needs server version 2 vs baseVersion 1.
    const repository = createFakeSyncRepository([
      makeChangeLogRow({
        changeId: 1,
        orgId: ORG_1,
        entity: "sales_order",
        entityId: "server-order-1",
        clientEntityId: "0196a000-0000-7000-8000-000000000002",
        serverEntityId: "server-order-1",
        version: 2,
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
    })
    const update = makeSyncMutation({ op: "update", baseVersion: 1, patch: { notes: "x" } })
    const replayed = await service.postMutations(ACTOR, ORG_1, { mutations: [update] })
    expect(unwrapOk(replayed).results[0]!.reasonCode).toBe(SyncErrorCode.SYNC_VERSION_CONFLICT)
    const result = await service.getConflict(ACTOR, ORG_2, update.id)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_CONFLICT_NOT_FOUND)
  })
})
