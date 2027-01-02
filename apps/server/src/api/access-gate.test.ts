import type { EntitlementPort } from "@avuny/entitlements"
import { Hono } from "hono"
import { describe, expect, it } from "vitest"

import { createAccessGate, matchRestrictedWrite } from "./access-gate.js"

const ORG = "11111111-1111-4111-8111-111111111111"
const base = `/party/organizations/${ORG}/parties`

const portFor = (accessState: string): EntitlementPort =>
  ({
    snapshot: async () => ({ accessState }),
    // #2239: the gate asks for the request-time state, so a port that only answers `snapshot`
    // is a port the gate cannot read.
    accessStateForRequest: async () => accessState,
  }) as unknown as EntitlementPort

/** A port that throws, with a counter, so a test can prove the read was never attempted. */
const throwingPort = () => {
  const port = {
    calls: 0,
    snapshot: async () => {
      port.calls += 1
      throw new Error("no snapshot")
    },
    accessStateForRequest: async () => {
      port.calls += 1
      throw new Error("no snapshot")
    },
  }
  return port
}

const appWith = (
  accessState: string,
  isAuthenticated: () => boolean = () => true
) => {
  const app = new Hono()
  app.use("/*", createAccessGate(portFor(accessState), isAuthenticated))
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
    expect(
      matchRestrictedWrite(
        "POST",
        `/dataExchange/organizations/${ORG}/data-exchange/exports`
      )
    ).toBeNull()
    expect(
      matchRestrictedWrite("POST", `/tax/organizations/${ORG}/tax/calculate`)
    ).toBeNull()
  })

  it("never gates billing or session routes", () => {
    expect(
      matchRestrictedWrite("POST", `/billing/organizations/${ORG}/checkout`)
    ).toBeNull()
    expect(matchRestrictedWrite("POST", "/auth/sign-in")).toBeNull()
    expect(
      matchRestrictedWrite("POST", `/organizations/me/organizations/${ORG}/touch`)
    ).toBeNull()
  })
})

describe("access gate middleware (#1087, #2140)", () => {
  it("refuses a restricted write with 402 and a machine-readable upgrade payload", async () => {
    const res = await appWith("restricted").request(base, { method: "POST" })
    expect(res.status).toBe(402)
    const body = (await res.json()) as {
      code: string
      message: string
      upgrade: { path: string; orgId: string }
    }
    expect(body.code).toBe("SUBSCRIPTION_ACCESS_RESTRICTED")
    expect(body.message).toMatch(/subscription has ended/)
    expect(body.message).toMatch(/Renewing the subscription/)
    // The caller can buy the fix, and the payload says where (#2140 criterion 3).
    expect(body.upgrade).toEqual({ path: "/billing", orgId: ORG })
  })

  it("refuses a suspended write with 403 and its own code, never the renew message", async () => {
    const res = await appWith("suspended").request(base, { method: "POST" })
    expect(res.status).toBe(403)
    const body = (await res.json()) as { code: string; message: string }
    expect(body.code).toBe("ORGANIZATION_ACCESS_SUSPENDED")
    // A suspended tenant has nothing to renew, so the money message would be a lie (#2140).
    expect(body.message).not.toMatch(/Renewing the subscription/)
    expect(body.message).toMatch(/suspended/)
  })

  it("keeps a suspended organization's reads, export and billing open", async () => {
    const app = appWith("suspended")
    expect((await app.request(base)).status).toBe(200)
    const exp = await app.request(
      `/dataExchange/organizations/${ORG}/data-exchange/exports/sync`,
      { method: "POST" }
    )
    expect(exp.status).toBe(200)
    const billing = await app.request(`/billing/organizations/${ORG}/checkout`, {
      method: "POST",
    })
    expect(billing.status).toBe(200)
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

  it("fails closed with 503, never 402, when the access state cannot be read", async () => {
    const port = throwingPort()
    const app = new Hono()
    app.use("/*", createAccessGate(port as unknown as EntitlementPort, () => true))
    app.all("/*", (c) => c.json({ ok: true }))
    const res = await app.request(base, { method: "POST" })
    expect(res.status).toBe(503)
    const body = (await res.json()) as { code: string; message: string }
    expect(body.code).toBe("ENTITLEMENT_UNAVAILABLE")
    // An error must never tell the customer to pay (#2140 criterion 2).
    expect(body.message).not.toMatch(/Renew/)
    expect(port.calls).toBe(1)
  })

  it("leaves a request with no verifiable token to its own authentication", async () => {
    // The gate runs above every route (#2140 finding), so an unauthenticated request must not
    // pay an entitlement read: the route answers 401 for free, and a fail-closed gate that read
    // anyway would be an unauthenticated way to drive 503s.
    const port = throwingPort()
    const app = new Hono()
    app.use("/*", createAccessGate(port as unknown as EntitlementPort, () => false))
    app.all("/*", (c) => c.json({ ok: true }))
    expect((await app.request(base, { method: "POST" })).status).toBe(200)
    expect(port.calls).toBe(0)
  })
})

/**
 * #2239: the gate has to judge the request by the state the subscription says, not only by the
 * snapshot a job writes. A stored `full` with an ended trial is the exact hole: the row says the
 * trial has passed, the snapshot has not been recomputed, and every write was passing.
 *
 * The refusal status follows #2140: a restricted write is 402 with the upgrade payload, so this
 * block asserts 402 and the code, not the 403 it asserted before the owner's B1 ruling.
 */
describe("access gate reads the request-time state (#2239)", () => {
  it("refuses a write when the snapshot is stale but the trial has ended", async () => {
    const app = new Hono()
    const port = {
      snapshot: async () => ({ accessState: "full" }),
      accessStateForRequest: async () => "restricted",
    } as unknown as EntitlementPort
    app.use("/*", createAccessGate(port, () => true))
    app.all("/*", (c) => c.json({ ok: true }))

    const res = await app.request(base, { method: "POST" })
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({
      code: "SUBSCRIPTION_ACCESS_RESTRICTED",
      upgrade: { path: "/billing", orgId: ORG },
    })
  })

  it("still lets a read through in that state", async () => {
    const app = new Hono()
    const port = {
      snapshot: async () => ({ accessState: "full" }),
      accessStateForRequest: async () => "restricted",
    } as unknown as EntitlementPort
    app.use("/*", createAccessGate(port, () => true))
    app.all("/*", (c) => c.json({ ok: true }))

    const res = await app.request(base, { method: "GET" })
    expect(res.status).toBe(200)
  })
})
