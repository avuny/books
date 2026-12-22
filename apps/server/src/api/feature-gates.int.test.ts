import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import {
  organizationEntitlementOverrides,
  organizationFeatures,
  platformSettings,
  warehouses,
} from "@avuny/db"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  recomputeEntitlements,
} from "@avuny/entitlements"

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
    // The gate has a case for "the plan does not include this feature". Since #1919 a new
    // organization starts on Pro, which includes it, so the fixture states the plan it needs
    // instead of inheriting one: Free. The row is removed again so the rest of the file is
    // unaffected - the organization's subscription is fixed at creation.
    await db
      .insert(platformSettings)
      .values({
        key: NEW_ORG_DEFAULTS_SETTING_KEY,
        value: { defaultPlanCode: "free", trialDays: 0, defaultAppMode: null },
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: { defaultPlanCode: "free", trialDays: 0, defaultAppMode: null } },
      })
    try {
      orgId = (await createUserWithOrganization(t.app)).org.id
    } finally {
      await db
        .delete(platformSettings)
        .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
    }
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
    const notInPlan = await create("physical")
    expect(notInPlan.nexted).toBe(false)
    expect(notInPlan.out?.status).toBe(403)
    expect(notInPlan.out?.body.code).toBe("FEATURE_NOT_IN_PLAN")

    await db.insert(organizationEntitlementOverrides).values({
      orgId,
      key: KEY,
      kind: "feature",
      value: true,
      reason: "gate test",
    })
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
