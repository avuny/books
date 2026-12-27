import type { EntitlementPort } from "@avuny/entitlements"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import { createAccessGate, matchRestrictedWrite } from "./access-gate.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const base = `/party/organizations/${ORG}/parties`

const portFor = (accessState: string): EntitlementPort =>
  ({
    snapshot: async () => ({ accessState }),
    accessStateForRequest: async () => accessState,
  }) as unknown as EntitlementPort

const appWith = (accessState: string) => {
  const app = new Hono()
  app.use("/*", createAccessGate(portFor(accessState)))
  app.all("/*", (c) => c.json({ ok: true }))
  return app
}

describe("access gate classification (#1087)", () => {
  it("classifies writes by business effect, not verb", () => {
    expect(matchRestrictedWrite("POST", base)).toBe(ORG)
    expect(matchRestrictedWrite("PATCH", `${base}/x`)).toBe(ORG)
    expect(matchRestrictedWrite("DELETE", `${base}/x`)).toBe(ORG)
    expect(
      matchRestrictedWrite(
        "POST",
        `/dataExchange/organizations/${ORG}/data-exchange/imports`
      )
    ).toBe(ORG)
    expect(
      matchRestrictedWrite("POST", `/sync/organizations/${ORG}/sync/mutations`)
    ).toBe(ORG)
  })

  it("keeps reads and read-effect POSTs open", () => {
    expect(matchRestrictedWrite("GET", base)).toBeNull()
    expect(matchRestrictedWrite("HEAD", base)).toBeNull()
    for (const path of [
      `/dataExchange/organizations/${ORG}/data-exchange/exports`,
      `/dataExchange/organizations/${ORG}/data-exchange/exports/sync`,
      `/dataExchange/organizations/${ORG}/data-exchange/packages/export`,
      `/dataExchange/organizations/${ORG}/data-exchange/exports/job1/advance`,
      `/dataExchange/organizations/${ORG}/data-exchange/exports/job1/cancel`,
      `/tax/organizations/${ORG}/tax/calculate`,
      `/leave/organizations/${ORG}/hr/leave/day-count-preview`,
    ]) {
      expect(matchRestrictedWrite("POST", path), path).toBeNull()
    }
  })

  it("never gates billing or session routes", () => {
    expect(
      matchRestrictedWrite("POST", `/billing/organizations/${ORG}/checkout`)
    ).toBeNull()
    expect(
      matchRestrictedWrite("POST", `/billing/organizations/${ORG}/resume`)
    ).toBeNull()
    expect(matchRestrictedWrite("POST", "/auth/sign-in")).toBeNull()
    expect(
      matchRestrictedWrite("POST", `/organizations/me/organizations/${ORG}/touch`)
    ).toBeNull()
  })
})

describe("access gate middleware (#1087)", () => {
  it("refuses a restricted write with the typed error", async () => {
    const res = await appWith("restricted").request(base, { method: "POST" })
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code: string; message: string }
    expect(body.code).toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(body.message).toMatch(/subscription has ended/)
    expect(body.message).toMatch(/Renewing the subscription/)
  })

  it("lets restricted reads and exports through", async () => {
    const app = appWith("restricted")
    expect((await app.request(base)).status).toBe(200)
    const exp = await app.request(
      `/dataExchange/organizations/${ORG}/data-exchange/exports/sync`,
      { method: "POST" }
    )
    expect(exp.status).toBe(200)
  })

  it("leaves full and grace organizations untouched", async () => {
    for (const state of ["full", "grace"]) {
      const res = await appWith(state).request(base, { method: "POST" })
      expect(res.status, state).toBe(200)
    }
  })

  it("passes an unknown organization to the route's own checks", async () => {
    const port = {
      snapshot: async () => {
        throw new Error("no snapshot")
      },
      accessStateForRequest: async () => {
        throw new Error("no snapshot")
      },
    } as unknown as EntitlementPort
    const app = new Hono()
    app.use("/*", createAccessGate(port))
    app.all("/*", (c) => c.json({ ok: true }))
    expect((await app.request(base, { method: "POST" })).status).toBe(200)
  })
})

/**
 * #2239: the gate has to judge the request by the state the subscription says, not only by the
 * snapshot a job writes. A stored `full` with an ended trial is the exact hole: the row says the
 * trial has passed, the snapshot has not been recomputed, and every write was passing.
 */
describe("access gate reads the request-time state (#2239)", () => {
  it("refuses a write when the snapshot is stale but the trial has ended", async () => {
    const app = new Hono()
    const port = {
      snapshot: async () => ({ accessState: "full" }),
      accessStateForRequest: async () => "restricted",
    } as unknown as EntitlementPort
    app.use("/*", createAccessGate(port))
    app.all("/*", (c) => c.json({ ok: true }))

    const res = await app.request(base, { method: "POST" })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({
      code: "SUBSCRIPTION_ACCESS_RESTRICTED",
    })
  })

  it("still lets a read through in that state", async () => {
    const app = new Hono()
    const port = {
      snapshot: async () => ({ accessState: "full" }),
      accessStateForRequest: async () => "restricted",
    } as unknown as EntitlementPort
    app.use("/*", createAccessGate(port))
    app.all("/*", (c) => c.json({ ok: true }))

    const res = await app.request(base, { method: "GET" })
    expect(res.status).toBe(200)
  })
})
