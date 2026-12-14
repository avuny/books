import { beforeAll, describe, expect, it, vi } from "vitest"
import type { DashboardLayout } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import { organizationEntitlementOverrides, organizationModules } from "@avuny/db"
import { getPermissionChecker } from "../role/index.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Evidence, not a budget. The e2e CI run showed /layout taking 2 to 3 seconds. getLayout awaits one
 * permission check per access key, one after the other. This test counts the checks for one layout
 * call and prints serial wall time over repeated calls on the real test database, so a later change can
 * be judged against numbers. It asserts only that the layout is correct and that the counting worked.
 * It does NOT claim a production p95 or that the 500 ms widget target is met.
 */
const CALLS = 15
const pct = (ms: number[], p: number) => [...ms].sort((a, b) => a - b)[Math.ceil(ms.length * p) - 1]!

describe("dashboard layout latency (measurement)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  it("counts permission checks per layout call and records serial timings", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    // A new organization has no enabled module, so its layout is empty. Enable sales like the perf test does.
    await db
      .insert(organizationEntitlementOverrides)
      .values({ orgId: org.id, key: "module.sales", kind: "module", value: true, reason: "layout latency" })
    await db.insert(organizationModules).values({ orgId: org.id, moduleKey: "module.sales", enabled: true })
    await recomputeEntitlements(db, org.id, { cause: "layout_latency" })
    const checker = getPermissionChecker()
    const spy = vi.spyOn(checker, "check")
    const url = `/dashboard/organizations/${org.id}/layout`
    expectOk(await owner.api.get<DashboardLayout>(url)) // warm up connection and module caches
    spy.mockClear()
    const ms: number[] = []
    let widgets = 0
    for (let i = 0; i < CALLS; i++) {
      const start = performance.now()
      const layout = expectOk(await owner.api.get<DashboardLayout>(url))
      ms.push(performance.now() - start)
      widgets = layout.widgets.length
    }
    const checksPerCall = spy.mock.calls.length / CALLS
    spy.mockRestore()
    console.log(
      `[layout-latency] widgets=${widgets} permissionChecksPerCall=${checksPerCall} ` +
        `p50=${Math.round(pct(ms, 0.5))}ms p95=${Math.round(pct(ms, 0.95))}ms max=${Math.round(Math.max(...ms))}ms calls=${CALLS}`
    )
    expect(widgets).toBeGreaterThan(0)
    expect(checksPerCall).toBeGreaterThan(0)
  })
})
