import { beforeAll, describe, expect, it } from "vitest"
import { Hono } from "hono"

import { createModuleGate } from "./module-gate.js"
import {
  createTestApp,
  createUserWithOrganization,
} from "./test-support/index.js"

/**
 * The gate against the real database. A fresh organization is on the default plan, which includes
 * inventory but not sales. The gate is mounted directly because route tests run with the gate off.
 */
describe("module gate (real database)", () => {
  let orgId: string

  beforeAll(async () => {
    const t = await createTestApp()
    const { org } = await createUserWithOrganization(t.app)
    orgId = org.id
  })

  const appFor = (modules: Parameters<typeof createModuleGate>[0]) => {
    const app = new Hono()
    app.use(
      "/g/*",
      // Authenticated caller: anonymous requests skip the gate (#2004) and are
      // covered by the unit tests; this suite proves the entitlement read itself.
      createModuleGate(modules, undefined, undefined, () => true)
    )
    app.get("/g/organizations/:id/x", (c) => c.json({ ok: true }))
    return app
  }

  it("lets a module in the plan through", async () => {
    const res = await appFor(["inventory"]).request(
      `/g/organizations/${orgId}/x`
    )
    expect(res.status).toBe(200)
  })

  it("refuses a module the plan does not include", async () => {
    const res = await appFor(["sales"]).request(`/g/organizations/${orgId}/x`)
    expect(res.status).toBe(403)
    expect(((await res.json()) as { code: string }).code).toBe(
      "MODULE_NOT_ENABLED"
    )
  })

  it("leaves an unknown organization to the route's own checks", async () => {
    const res = await appFor(["sales"]).request(
      "/g/organizations/00000000-0000-0000-0000-000000000000/x"
    )
    expect(res.status).toBe(200)
  })
})
