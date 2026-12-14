import { describe, expect, it } from "vitest"
import { SyncErrorCode } from "@avuny/contracts/sync"
import type { SyncChangeLog } from "@avuny/db"
import { createSyncService } from "../sync.service.js"
import {
  createFakeSyncRepository,
  FakeActivityLog,
  FakePermissionChecker,
  FakeReferencePort,
  FakeSalesOrderPort,
  makeChangeLogRow,
  makeSyncMutation,
  unwrapOk,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"
const OTHER_ORG = "org-2"

function setup(initialChanges: SyncChangeLog[] = []) {
  const repository = createFakeSyncRepository(initialChanges)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const salesOrders = new FakeSalesOrderPort()
  const references = new FakeReferencePort()
  const service = createSyncService({
    repository,
    permissions,
    activityLog,
    salesOrders,
    references,
  })
  return { service, repository, permissions, activityLog, salesOrders, references }
}

const invoiceCapture = (overrides = {}) =>
  makeSyncMutation({
    id: "0196a000-0000-7000-8000-000000000011",
    entity: "sales_invoice",
    entityId: "0196a000-0000-7000-8000-000000000012",
    patch: {
      salesOrderId: "0196a000-0000-7000-8000-000000000002",
      partyId: "0196a000-0000-7000-8000-000000000003",
      invoiceDate: "2026-11-30",
      lines: [
        {
          itemId: "0196a000-0000-7000-8000-000000000004",
          unitId: "0196a000-0000-7000-8000-000000000006",
          quantity: "2",
          unitPrice: "12500",
          taxRateBps: 1500,
        },
      ],
      capturedAt: "2026-11-30T10:00:00.000Z",
    },
    ...overrides,
  })

const paymentCapture = (overrides = {}) =>
  makeSyncMutation({
    id: "0196a000-0000-7000-8000-000000000021",
    entity: "customer_payment",
    entityId: "0196a000-0000-7000-8000-000000000022",
    patch: {
      partyId: "0196a000-0000-7000-8000-000000000003",
      paymentDate: "2026-11-30",
      method: "cash",
      amountMinor: "25000",
      capturedAt: "2026-11-30T10:00:00.000Z",
    },
    ...overrides,
  })

describe("sync service — postMutations", () => {
  it("checks push permission first", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [makeSyncMutation()],
    })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe("ROLE_PERMISSION_DENIED")
    expect(t.salesOrders.created).toHaveLength(0)
  })

  it("applies a sales-order draft create through the domain service and records the client→server id remap", async () => {
    const t = setup()
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [makeSyncMutation()],
    })
    expect(result.success).toBe(true)
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("applied")
    expect(entry.serverVersion).toBe(1)
    expect(entry.serverEntity?.id).toBe("server-order-1")
    expect(entry.serverEntity?.clientEntityId).toBe(
      "0196a000-0000-7000-8000-000000000002"
    )
    expect(entry.serverEntity?.number).toBe("SO-000001")
    expect(t.repository.changes).toHaveLength(1)
    expect(t.repository.changes[0]!.clientEntityId).toBe(
      "0196a000-0000-7000-8000-000000000002"
    )
  })

  it("replay returns the stored result as duplicate (no double-post)", async () => {
    const t = setup()
    const input = { mutations: [makeSyncMutation()] }
    const first = await t.service.postMutations(ACTOR, ORG, input)
    expect(unwrapOk(first).results[0]!.status).toBe("applied")
    const second = await t.service.postMutations(ACTOR, ORG, input)
    const entry = unwrapOk(second).results[0]!
    expect(entry.status).toBe("duplicate")
    expect(entry.serverVersion).toBe(1)
    expect(entry.serverEntity?.id).toBe("server-order-1")
    expect(t.salesOrders.created).toHaveLength(1)
    expect(t.repository.changes).toHaveLength(1)
  })

  it("two orgs can use the same idempotency key (keys are client-supplied)", async () => {
    const t = setup()
    const input = { mutations: [makeSyncMutation()] }
    const first = await t.service.postMutations(ACTOR, ORG, input)
    expect(unwrapOk(first).results[0]!.status).toBe("applied")
    // Same mutation id, different org: a fresh apply, not org 1's
    // duplicate and not an idempotency conflict.
    const second = await t.service.postMutations(ACTOR, OTHER_ORG, input)
    const entry = unwrapOk(second).results[0]!
    expect(entry.status).toBe("applied")
    expect(t.salesOrders.created).toHaveLength(2)
  })

  it("same key + different payload → 422 idempotency conflict, no second apply", async () => {
    const t = setup()
    await t.service.postMutations(ACTOR, ORG, { mutations: [makeSyncMutation()] })
    const changed = makeSyncMutation({
      patch: {
        partyId: "0196a000-0000-7000-8000-000000000099",
        orderDate: "2026-11-30",
        lines: [],
      },
    })
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [changed],
    })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("failed")
    expect(entry.reasonCode).toBe(SyncErrorCode.SYNC_IDEMPOTENCY_CONFLICT)
    expect(t.salesOrders.created).toHaveLength(1)
  })

  it("baseVersion mismatch → 409 version conflict with the server version", async () => {
    const t = setup([
      makeChangeLogRow({ changeId: 1, version: 2 }),
    ])
    const update = makeSyncMutation({ op: "update", baseVersion: 1, patch: { notes: "x" } })
    const result = await t.service.postMutations(ACTOR, ORG, { mutations: [update] })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("failed")
    expect(entry.reasonCode).toBe(SyncErrorCode.SYNC_VERSION_CONFLICT)
    expect(entry.serverVersion).toBe(2)
  })

  it("rejects reference-entity mutations as not writable (failed, visible reason)", async () => {
    const t = setup()
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [makeSyncMutation({ entity: "item", op: "update", baseVersion: 0 })],
    })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("failed")
    expect(entry.reasonCode).toBe(SyncErrorCode.SYNC_ENTITY_NOT_WRITABLE)
  })

  it("rejects an unsupported schema version", async () => {
    const t = setup()
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [makeSyncMutation({ schemaVersion: 2 })],
    })
    expect(unwrapOk(result).results[0]!.reasonCode).toBe(
      SyncErrorCode.SYNC_UNSUPPORTED_SCHEMA_VERSION
    )
  })

  it("stores an offline invoice as a CAPTURED capture — never a posted invoice", async () => {
    const t = setup()
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [invoiceCapture()],
    })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("applied")
    expect(entry.serverEntity?.status).toBe("CAPTURED")
    const capture = await t.repository.findCapture(
      ORG,
      "sales_invoice",
      "0196a000-0000-7000-8000-000000000012"
    )
    expect(capture?.status).toBe("CAPTURED")
    expect(capture?.expiresAt).toBeNull()
  })

  it("marks a payment captured more than 72h ago as expired, never posted", async () => {
    const t = setup()
    const stale = paymentCapture({
      patch: {
        partyId: "0196a000-0000-7000-8000-000000000003",
        paymentDate: "2026-11-20",
        method: "cash",
        amountMinor: "25000",
        capturedAt: "2026-11-20T10:00:00.000Z",
      },
    })
    const result = await t.service.postMutations(ACTOR, ORG, { mutations: [stale] })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("failed")
    expect(entry.reasonCode).toBe(SyncErrorCode.SYNC_PAYMENT_EXPIRED)
    const capture = await t.repository.findCapture(
      ORG,
      "customer_payment",
      "0196a000-0000-7000-8000-000000000022"
    )
    expect(capture?.status).toBe("EXPIRED")
  })

  it("fails a capture visibly when the customer is inactive (no silent drop)", async () => {
    const t = setup()
    t.references.customerResult = { ok: false, reason: "party_inactive" }
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [invoiceCapture()],
    })
    const entry = unwrapOk(result).results[0]!
    expect(entry.status).toBe("failed")
    expect(entry.reasonCode).toBe(SyncErrorCode.SYNC_VALIDATION_FAILED)
    expect(entry.reason).toContain("party_inactive")
  })

  it("processes entries in order and keeps going after a per-entry failure", async () => {
    const t = setup()
    const bad = makeSyncMutation({
      id: "0196a000-0000-7000-8000-000000000031",
      entity: "item",
      op: "update",
      baseVersion: 0,
    })
    const good = makeSyncMutation({
      id: "0196a000-0000-7000-8000-000000000032",
    })
    const result = await t.service.postMutations(ACTOR, ORG, {
      mutations: [bad, good],
    })
    expect(unwrapOk(result).results).toHaveLength(2)
    expect(unwrapOk(result).results[0]!.status).toBe("failed")
    expect(unwrapOk(result).results[1]!.status).toBe("applied")
  })
})

describe("sync service — pull", () => {
  it("returns tombstone deletes from the change feed", async () => {
    const t = setup([
      makeChangeLogRow({
        changeId: 1,
        op: "delete",
        entity: "sales_order",
        entityId: "server-order-1",
        version: 2,
      }),
    ])
    const result = await t.service.pull(ACTOR, ORG, ACTOR, "device-1", null, 500)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).changes).toHaveLength(1)
    expect(unwrapOk(result).changes[0]!.op).toBe("delete")
    expect(unwrapOk(result).checkpoint).toBe("1")
    expect(unwrapOk(result).hasMore).toBe(false)
  })

  it("returns 410 when the checkpoint predates the oldest tombstone", async () => {
    const t = setup([makeChangeLogRow({ changeId: 5, version: 1 })])
    await t.repository.insertTombstone({
      orgId: ORG,
      entity: "sales_order",
      entityId: "server-order-1",
      changeId: 5,
    })
    const result = await t.service.pull(ACTOR, ORG, ACTOR, "device-1", "4", 500)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_CHECKPOINT_EXPIRED)
  })

  it("cross-tenant pull returns nothing from another tenant", async () => {
    const t = setup([
      makeChangeLogRow({ changeId: 1, orgId: ORG }),
      makeChangeLogRow({ changeId: 2, orgId: OTHER_ORG }),
    ])
    const result = await t.service.pull(ACTOR, OTHER_ORG, ACTOR, "device-1", null, 500)
    expect(result.success).toBe(true)
    expect(unwrapOk(result).changes).toHaveLength(1)
    expect(unwrapOk(result).changes[0]!.changeId).toBe(2)
  })

  it("pages with hasMore and advances the checkpoint", async () => {
    const t = setup([
      makeChangeLogRow({ changeId: 1, version: 1 }),
      makeChangeLogRow({ changeId: 2, version: 1, entityId: "server-order-2" }),
    ])
    const first = await t.service.pull(ACTOR, ORG, ACTOR, "device-1", null, 1)
    expect(unwrapOk(first).changes).toHaveLength(1)
    expect(unwrapOk(first).hasMore).toBe(true)
    expect(unwrapOk(first).checkpoint).toBe("1")
    const second = await t.service.pull(ACTOR, ORG, ACTOR, "device-1", "1", 1)
    expect(unwrapOk(second).changes).toHaveLength(1)
    expect(unwrapOk(second).hasMore).toBe(false)
    expect(unwrapOk(second).checkpoint).toBe("2")
  })

  it("rejects a malformed checkpoint", async () => {
    const t = setup()
    const result = await t.service.pull(ACTOR, ORG, ACTOR, "device-1", "not-a-checkpoint", 500)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(SyncErrorCode.SYNC_CHECKPOINT_INVALID)
  })
})

describe("sync service — getStatus", () => {
  it("reports the device checkpoint and the pending-capture count", async () => {
    const t = setup()
    await t.service.postMutations(ACTOR, ORG, { mutations: [invoiceCapture()] })
    const result = await t.service.getStatus(
      ACTOR,
      ORG,
      ACTOR,
      "0196a000-0000-7000-8000-000000000007"
    )
    expect(result.success).toBe(true)
    expect(unwrapOk(result).tenantId).toBe(ORG)
    expect(unwrapOk(result).pendingCount).toBe(1)
    expect(unwrapOk(result).schemaVersion).toBe(1)
  })
})
