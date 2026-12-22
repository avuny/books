import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  organizationEntitlementOverrides,
  organizationFeatures,
  warehouses,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"

import { db } from "./db.js"
import { createMultiWarehouseGate } from "./feature-gates.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const KEY = "feature.multi_warehouse"

describe("multi-warehouse gate (real database)", { timeout: 120_000 }, () => {
  let orgId: string
  const gate = createMultiWarehouseGate(db)
  const create = async (type: string) => {
    let nexted = false
    const out = await gate(
      {
        req: {
          method: "POST",
          path: `/warehouse/organizations/${orgId}/warehouses`,
          json: async () => ({ type }),
        },
        json: (body: unknown, status: number) => ({ body, status }),
      } as never,
      async () => {
        nexted = true
      }
    )
    return {
      nexted,
      out: out as unknown as
        { body: { code: string }; status: number } | undefined,
    }
  }

  beforeAll(async () => {
    const t = await createTestApp()
    orgId = (await createUserWithOrganization(t.app)).org.id
  })

  it("always lets a virtual warehouse and the first physical warehouse through", async () => {
    expect((await create("virtual")).nexted).toBe(true)
  })

  it("refuses a further physical warehouse unless the feature is on", async () => {
    await db.insert(warehouses).values({
      orgId,
      code: "WH-A",
      name: "Warehouse A",
      type: "physical",
    })
    // Since #1919 a fresh org starts on Pro, which includes the feature, so "not in plan" is stated
    // rather than inherited: this test is about the gate, not about what the starting plan grants.
    await db.insert(organizationEntitlementOverrides).values({
      orgId,
      key: KEY,
      kind: "feature",
      value: false,
      reason: "gate test: not in plan",
    })
    await recomputeEntitlements(db, orgId, { cause: "test" })
    const notInPlan = await create("physical")
    expect(notInPlan.nexted).toBe(false)
    expect(notInPlan.out?.status).toBe(403)
    expect(notInPlan.out?.body.code).toBe("FEATURE_NOT_IN_PLAN")

    await db
      .update(organizationEntitlementOverrides)
      .set({ value: true, reason: "gate test: in plan, feature off" })
      .where(eq(organizationEntitlementOverrides.orgId, orgId))
    await recomputeEntitlements(db, orgId, { cause: "test" })
    const off = await create("physical")
    expect(off.out?.body.code).toBe("FEATURE_OFF")

    await db
      .insert(organizationFeatures)
      .values({ orgId, featureKey: KEY, enabled: true })
    await recomputeEntitlements(db, orgId, { cause: "test" })
    expect((await create("physical")).nexted).toBe(true)
  })
})
