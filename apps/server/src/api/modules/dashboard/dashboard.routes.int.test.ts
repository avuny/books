import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import {
  DashboardErrorCode,
  type DashboardLayout,
  type DashboardWidgetResponse,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * First real-database slice of the dashboard (TEST-PLAN integration table): authentication, tenant
 * isolation, the layout and widget contract, the scope field (AC13), range validation and unknown ids.
 * Not covered yet, tracked in docs/modules/dashboard/PROGRESS.md "Open gaps": the role matrix with real
 * managed members (AC1, AC2, AC6), explicit deny (AC3), numbers against source reports (AC4), module off
 * (AC7), draft and reversed documents (AC11), second currency (AC14).
 */
describe("dashboard routes (integration)", () => {
  let t: TestApp
  const nil = "00000000-0000-0000-0000-000000000000"

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    expectFailure(await t.anonymous.get(`/dashboard/organizations/${nil}/layout`), 401)
    expectFailure(await t.anonymous.get(`/dashboard/organizations/${nil}/widgets/income`), 401)
  })

  it("does not let a user of another organization in", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    for (const path of [`layout`, `widgets/income`, `widgets/recent_activity`]) {
      const res = await b.owner.api.get(`/dashboard/organizations/${a.org.id}/${path}`)
      expect([403, 404]).toContain(res.status)
      expect(res.body?.success).toBe(false)
    }
  })

  it("answers 404 for an unknown widget id and 422 for a bad range", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(
      await owner.api.get(`/dashboard/organizations/${org.id}/widgets/${randomUUID()}`),
      404,
      DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND
    )
    expectFailure(
      await owner.api.get(`/dashboard/organizations/${org.id}/widgets/income`, {
        query: { range: "custom" },
      }),
      422,
      DashboardErrorCode.DASHBOARD_INVALID_RANGE
    )
    expectFailure(
      await owner.api.get(`/dashboard/organizations/${org.id}/widgets/income`, {
        query: { range: "custom", from: "2026-01-01", to: "2028-12-31" },
      }),
      422,
      DashboardErrorCode.DASHBOARD_INVALID_RANGE
    )
  })

  it("serves every widget the layout lists, each with scope organization (AC13)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const layout = expectOk(
      await owner.api.get<DashboardLayout>(`/dashboard/organizations/${org.id}/layout`),
      200
    )
    expect(Array.isArray(layout.widgets)).toBe(true)
    for (const w of layout.widgets) {
      const res = await owner.api.get<DashboardWidgetResponse>(
        `/dashboard/organizations/${org.id}/widgets/${w.id}`
      )
      const data = expectOk(res, 200)
      expect(data.id).toBe(w.id)
      expect(data.scope).toBe("organization")
      expect(res.headers.get("cache-control")).toContain("no-store")
    }
  })

  it("a brand new organization has no recent activity and no attention rows", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const layout = expectOk(
      await owner.api.get<DashboardLayout>(`/dashboard/organizations/${org.id}/layout`),
      200
    )
    for (const id of ["recent_activity", "attention"]) {
      if (!layout.widgets.some((w) => w.id === id)) continue
      const data = expectOk(
        await owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/${id}`
        ),
        200
      )
      expect(data.data.rows).toEqual([])
    }
  })
})
