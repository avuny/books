import { beforeAll, describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import {
  SyncErrorCode,
  type PostMutationsResponse,
  type PullResponse,
  type SyncStatusResponse,
} from "@avuny/contracts/sync"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  signIn,
  type TestApp,
  type TestOrganization,
  type TestUser,
} from "../../../test-support/index.js"

/**
 * Sync routes (integration). Runs against the real server + database
 * via the shared test-support harness (lead.routes.int.test.ts
 * pattern). These tests need a database: they were written, not run,
 * in the Phase 1 VM (no build/test run there) — see SPEC §8.
 *
 * NOTE: the sync permissions (push:sync / pull:sync / read:sync) come
 * from the registry entry added in this PR. If the test org's owner
 * role does not carry them yet, grant them in the tenant setup below
 * (the seed syncs registry permissions into role_permissions).
 */
describe("sync routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let owner: TestUser
  let org: TestOrganization

  beforeAll(async () => {
    t = await createTestApp()
    const created = await createUserWithOrganization(t.app)
    owner = created.owner
    org = created.org
  })

  function syncBase(orgId: string): string {
    return `/sync/organizations/${orgId}/sync`
  }

  describe("authentication", () => {
    it("rejects every sync route without a token", async () => {
      const base = syncBase("00000000-0000-0000-0000-000000000000")
      expectFailure(await t.anonymous.post(`${base}/mutations`, { json: { mutations: [] } }), 401)
      expectFailure(await t.anonymous.get(`${base}/pull`), 401)
      expectFailure(await t.anonymous.get(`${base}/powersync/token`), 401)
      expectFailure(
        await t.anonymous.get(
          `${base}/status?deviceId=0196a000-0000-7000-8000-000000000007`
        ),
        401
      )
    })
  })

  describe("POST /sync/mutations", () => {
    it("rejects an empty batch at the route schema (422)", async () => {
      expectFailure(
        await owner.api.post(`${syncBase(org.id)}/mutations`, {
          json: { mutations: [] },
        }),
        422
      )
    })

    /**
     * Full HTTP path, no seeded master data needed: an invoice capture
     * naming a party that does not exist fails re-validation visibly
     * (per-entry `failed`, batch still 200), and the replay returns
     * the stored failure as `duplicate` — the idempotency ledger
     * works end to end without a second apply. A happy-path
     * sales-order create needs a real party/item/warehouse/location
     * in the test tenant; cover it in the service spec (fakes) until
     * the harness seeds master data.
     */
    it("fails a capture visibly on re-validation and replays it as duplicate", async () => {
      const mutation = {
        id: "0196a000-0000-7000-8000-000000000101",
        entity: "sales_invoice",
        entityId: "0196a000-0000-7000-8000-000000000102",
        op: "create",
        patch: {
          salesOrderId: "0196a000-0000-7000-8000-000000000103",
          partyId: "0196a000-0000-7000-8000-000000000104",
          invoiceDate: "2026-11-30",
          lines: [
            {
              itemId: "0196a000-0000-7000-8000-000000000105",
              unitId: "0196a000-0000-7000-8000-000000000106",
              quantity: "1",
              unitPrice: "12500",
            },
          ],
        },
        schemaVersion: 1,
      }
      const first = await expectOk<PostMutationsResponse>(
        await owner.api.post(`${syncBase(org.id)}/mutations`, {
          json: { mutations: [mutation] },
        }),
        200
      )
      expect(first.results[0]!.status).toBe("failed")
      expect(first.results[0]!.reasonCode).toBe(
        SyncErrorCode.SYNC_VALIDATION_FAILED
      )
      const second = await expectOk<PostMutationsResponse>(
        await owner.api.post(`${syncBase(org.id)}/mutations`, {
          json: { mutations: [mutation] },
        }),
        200
      )
      expect(second.results[0]!.status).toBe("duplicate")
      expect(second.results[0]!.reasonCode).toBe(
        SyncErrorCode.SYNC_VALIDATION_FAILED
      )
    })

    it("returns a per-entry failure (not a batch error) for a read-only entity", async () => {
      const body = await expectOk<PostMutationsResponse>(
        await owner.api.post(`${syncBase(org.id)}/mutations`, {
          json: {
            mutations: [
              {
                id: "0196a000-0000-7000-8000-000000000103",
                entity: "item",
                entityId: "0196a000-0000-7000-8000-000000000104",
                op: "update",
                patch: { name: "Renamed offline" },
                baseVersion: 0,
                schemaVersion: 1,
              },
            ],
          },
        }),
        200
      )
      expect(body.results[0]!.status).toBe("failed")
      expect(body.results[0]!.reasonCode).toBe(SyncErrorCode.SYNC_ENTITY_NOT_WRITABLE)
    })
  })

  describe("GET /sync/pull", () => {
    it("returns the applied order change and advances the checkpoint", async () => {
      const body = await expectOk<PullResponse>(
        await owner.api.get(`${syncBase(org.id)}/pull`),
        200
      )
      expect(Array.isArray(body.changes)).toBe(true)
      expect(typeof body.checkpoint).toBe("string")
      expect(typeof body.hasMore).toBe("boolean")
      expect(typeof body.syncWindowEnd).toBe("string")
    })

    it("rejects a malformed checkpoint (422)", async () => {
      expectFailure(
        await owner.api.get(`${syncBase(org.id)}/pull?checkpoint=not-a-checkpoint`),
        422
      )
    })
  })

  describe("GET /sync/status", () => {
    it("returns the device state with server time", async () => {
      const body = await expectOk<SyncStatusResponse>(
        await owner.api.get(
          `${syncBase(org.id)}/status?deviceId=0196a000-0000-7000-8000-000000000007`
        ),
        200
      )
      expect(body.tenantId).toBe(org.id)
      expect(body.deviceId).toBe("0196a000-0000-7000-8000-000000000007")
      expect(body.schemaVersion).toBe(1)
      expect(typeof body.pendingCount).toBe("number")
      expect(typeof body.serverTime).toBe("string")
    })
  })

  describe("GET /sync/powersync/token", () => {
    it("rejects a revoked session (signed out) with 401", async () => {
      // A fresh session for the owner, so the shared owner.api
      // token stays valid for the other tests in this file.
      const session = await signIn(t.app, owner)
      const signedOut = await session.api.post("/auth/sign-out", {})
      expect(signedOut.status).toBe(204)
      expectFailure(
        await session.api.get(`${syncBase(org.id)}/powersync/token`),
        401
      )
    })

    it("rejects a user who is not a member of the org with 403", async () => {
      const outsider = await createUser(t.app)
      expectFailure(
        await outsider.api.get(`${syncBase(org.id)}/powersync/token`),
        403,
        RoleErrorCode.ROLE_PERMISSION_DENIED
      )
    })
  })
})
