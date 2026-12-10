import { describe, expect, it, vi } from "vitest"
import type { MiddlewareHandler } from "hono"
import { createOpenAPIRouter } from "@avuny/hono"
import { fail, ok } from "@avuny/utils"
import { DataExchangeErrorCode as Code } from "@avuny/contracts"
import { getTrialBalanceReportRoute } from "./get-trial-balance-report.route.js"

/**
 * #1216: the data-exchange trial-balance report serves the same money figures as the accounting
 * `/reports/trial-balance` read, so it asks for the same two keys, in the same order (#1182/#1211).
 */
describe("data-exchange trial balance report route (#1216)", () => {
  const userId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01"
  const orgId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a02"
  const path = `/organizations/${orgId}/data-exchange/reports/trial-balance`

  const balance = {
    asOf: "2026-12-09",
    currency: "EGP",
    rows: [],
    groups: [],
    totalDebit: "0",
    totalCredit: "0",
    isBalanced: true,
  }

  const requireAuth: MiddlewareHandler = async (c, next) => {
    c.set("user", { id: userId })
    await next()
  }
  const allow = () => (async (_c: any, next: any) => next()) as MiddlewareHandler
  /** Records what the route asked for, and lets the request through. */
  const recordPermission = (asked: string[]) => (permission: string) =>
    (async (_c: any, next: any) => {
      asked.push(permission)
      await next()
    }) as MiddlewareHandler
  const deny = () =>
    (async (c: any) => c.json({ success: false, error: "ROLE_PERMISSION_DENIED", msg: "no" }, 403)) as MiddlewareHandler
  const mount = (route: ReturnType<typeof createOpenAPIRouter>) => {
    const app = createOpenAPIRouter()
    app.route("/", route)
    return app
  }

  it("asks for read:accounting and read_financial:accounting, in that order, and serves the report", async () => {
    const service: any = { getTrialBalanceReport: vi.fn().mockResolvedValue(ok({ data: balance })) }
    const asked: string[] = []
    const res = await mount(
      getTrialBalanceReportRoute({ service, requireAuth, requirePermission: recordPermission(asked) as any })
    ).request(path)

    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, data: { currency: "EGP", isBalanced: true } })
    expect(asked).toEqual(["read:accounting", "read_financial:accounting"])
    expect(service.getTrialBalanceReport).toHaveBeenCalledWith(userId, orgId, {})
  })

  it("denies the report to a member without the financial grant", async () => {
    const service: any = { getTrialBalanceReport: vi.fn() }
    const res = await mount(
      getTrialBalanceReportRoute({ service, requireAuth, requirePermission: deny as any })
    ).request(path)

    expect(res.status).toBe(403)
    expect(service.getTrialBalanceReport).not.toHaveBeenCalled()
  })

  it("keeps the data-exchange error path and the query validation", async () => {
    const service: any = {
      getTrialBalanceReport: vi.fn().mockResolvedValue(fail({ error: Code.IMPORT_ENTITY_UNSUPPORTED, msg: "x" })),
    }
    const app = mount(getTrialBalanceReportRoute({ service, requireAuth, requirePermission: allow as any }))

    expect((await app.request(path)).status).toBe(400)
    expect((await app.request(`${path}?asOf=yesterday`)).status).toBe(422)
  })
})
