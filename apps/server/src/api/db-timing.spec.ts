import { describe, expect, it } from "vitest"
import { neonRegionOf, newDbTimingScope, recordDbCall, runWithDbTiming, timed } from "@avuny/db"
import { isTimedRoute } from "./db-timing.js"

describe("db timing", () => {
  it("times sign-in, the purchase order list, and the two routes #1442 measured", () => {
    expect(isTimedRoute("POST", "/api/auth/sign-in")).toBe(true)
    expect(isTimedRoute("GET", "/api/purchaseOrder/organizations/abc/purchase-orders")).toBe(true)
    expect(isTimedRoute("GET", "/api/organizations")).toBe(true)
    expect(isTimedRoute("GET", "/api/sidebar/abc/sidebar")).toBe(true)
    expect(isTimedRoute("GET", "/api/auth/sign-in")).toBe(false)
    expect(isTimedRoute("GET", "/api/purchaseOrder/organizations/abc/purchase-orders/xyz")).toBe(false)
    // The organization list is timed at the collection only: a single organization is a
    // different query and is not part of the measurement #1442 asked for.
    expect(isTimedRoute("GET", "/api/organizations/abc")).toBe(false)
    expect(isTimedRoute("GET", "/api/sidebar/abc/sidebar/extra")).toBe(false)
    expect(isTimedRoute("GET", "/api/health")).toBe(false)
  })

  it("accumulates calls inside a scope and ignores calls outside one", async () => {
    recordDbCall("http", 99) // no scope open: ignored
    const scope = newDbTimingScope()
    await runWithDbTiming(scope, async () => {
      recordDbCall("http", 10)
      recordDbCall("http", 30)
      await timed("tx", async () => undefined)
    })
    expect(scope.httpCalls).toBe(2)
    expect(scope.httpMs).toBe(40)
    expect(scope.httpMaxMs).toBe(30)
    expect(scope.txCalls).toBe(1)
  })

  it("records a call that throws and rethrows it", async () => {
    const scope = newDbTimingScope()
    await expect(
      runWithDbTiming(scope, () => timed("http", async () => Promise.reject(new Error("boom"))))
    ).rejects.toThrow("boom")
    expect(scope.httpCalls).toBe(1)
  })

  it("extracts only the region from a Neon host, never credentials", () => {
    expect(neonRegionOf("postgres://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/db")).toBe("eu-central-1")
    expect(neonRegionOf("postgres://u:p@db.localtest.me:5432/x")).toBeNull()
    expect(neonRegionOf(undefined)).toBeNull()
  })
})
