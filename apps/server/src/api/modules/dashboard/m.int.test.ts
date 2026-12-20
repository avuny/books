import { beforeAll, describe, expect, it } from "vitest"
import {
  DashboardErrorCode,
  type DashboardLayout,
  type DashboardWidgetResponse,
} from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Module entitlement against a real database (TEST-PLAN AC7). A new organization starts with few
 * modules, so the test switches accounting on through the same inputs the product uses (an entitlement
 * override plus the owner switch) and recomputes the snapshot. New dashboard coverage, separate from
 * the existing entitlement suites.
 */
describe("dashboard module entitlement (integration)", () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const setModule = async (orgId: string, key: string, on: boolean) => {
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId, key: `module.${key}`, kind: "module", value: true, reason: "dashboard test" })
      .onConflictDoNothing()
    await db
      .insert(organizationModules)
      .values({ orgId, moduleKey: `module.${key}`, enabled: on })
      .onConflictDoUpdate({
        target: [organizationModules.orgId, organizationModules.moduleKey],
        set: { enabled: on },
      })
    await recomputeEntitlements(db, orgId, { cause: "dashboard_test" })
  }

  it("lists accounting widgets only while accounting is on, and refuses them when it is off (AC7)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/dashboard/organizations/${org.id}`
    const ids = async () =>
      expectOk(await owner.api.get<DashboardLayout>(`${base}/layout`), 200).widgets.map(
        (w: { id: string }) => w.id
      )

    expect(await ids()).not.toContain("income")
    expectFailure(
      await owner.api.get(`${base}/widgets/income`),
      403,
      DashboardErrorCode.DASHBOARD_MODULE_NOT_ENABLED
    )

    await setModule(org.id, "accounting", true)
    expect(await ids()).toContain("income")
    const res = expectOk(await owner.api.get<DashboardWidgetResponse>(`${base}/widgets/income`), 200)
    expect(res.id).toBe("income")

    await setModule(org.id, "accounting", false)
    expect(await ids()).not.toContain("income")
    expectFailure(
      await owner.api.get(`${base}/widgets/income`),
      403,
      DashboardErrorCode.DASHBOARD_MODULE_NOT_ENABLED
    )
  })
})
