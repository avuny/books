import { beforeAll, describe, expect, it } from "vitest"

import {
  getEntitlementSnapshot,
  recomputeEntitlements,
  setOrganizationFeature,
  type FeatureFactsProvider,
} from "@avuny/entitlements"
import { organizationEntitlementOverrides } from "@avuny/db"

import { db } from "./db.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

const KEY = "feature.switch_test"

describe("organization feature switch (real database)", () => {
  let orgId: string
  let drafts = 0
  const provider: FeatureFactsProvider = {
    async facts() {
      return {
        touches: "new_documents",
        enabledDependents: [],
        draftCount: drafts,
      }
    },
  }
  const stateOf = async () => getEntitlementSnapshot(db, orgId)

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
  })

  it("refuses a feature the plan does not include", async () => {
    await recomputeEntitlements(db, orgId, { cause: "test" })
    const r = await setOrganizationFeature(db, provider, {
      orgId,
      key: KEY,
      enabled: true,
    })
    expect(r).toEqual({ ok: false, code: "FEATURE_NOT_IN_PLAN" })
  })

  it("is enabled once entitled, then switches off and on", async () => {
    await db.insert(organizationEntitlementOverrides).values({
      orgId,
      key: KEY,
      kind: "feature",
      value: true,
      reason: "feature switch test",
    })
    await recomputeEntitlements(db, orgId, { cause: "test" })
    expect((await stateOf()).featureStates?.[KEY]).toBe("enabled")

    expect(
      await setOrganizationFeature(db, provider, {
        orgId,
        key: KEY,
        enabled: false,
      })
    ).toEqual({ ok: true, changed: true })
    expect((await stateOf()).featureStates?.[KEY]).toBe("off")

    expect(
      await setOrganizationFeature(db, provider, {
        orgId,
        key: KEY,
        enabled: true,
      })
    ).toEqual({ ok: true, changed: true })
    expect((await stateOf()).featureStates?.[KEY]).toBe("enabled")
  })

  it("refuses to disable while drafts depend on it, with the blockers", async () => {
    drafts = 2
    const r = await setOrganizationFeature(db, provider, {
      orgId,
      key: KEY,
      enabled: false,
    })
    expect(r).toEqual({
      ok: false,
      code: "FEATURE_CANNOT_DISABLE",
      blockers: [{ code: "FEATURE_HAS_DRAFTS", key: KEY, count: 2 }],
    })
    expect((await stateOf()).featureStates?.[KEY]).toBe("enabled")
    drafts = 0
  })
})
