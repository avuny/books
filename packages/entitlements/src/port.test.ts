import type { EntitlementSnapshot } from "@avuny/contracts/entitlement"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  checkLimit,
  createEntitlementPort,
  isFeatureEffective,
  isModuleEffective,
  limitFromSnapshot,
} from "./port.js"
import { getEntitlementSnapshot } from "./recompute.js"
import {
  deriveRequestAccessState,
  loadRequestSubscription,
} from "./request-access.js"

// The seam test below drives `accessStateForRequest` with both of its reads mocked: the
// stored snapshot and the subscription loader. That is what lets it assert the loader is
// never called for a suspended organization, rather than merely that the answer is right.
vi.mock("./recompute.js", () => ({
  getEntitlementSnapshot: vi.fn(),
}))

vi.mock("./request-access.js", () => ({
  deriveRequestAccessState: vi.fn(),
  loadRequestSubscription: vi.fn(),
}))

const snap = {
  orgId: "o",
  version: 1,
  accessState: "full",
  modules: {
    core: { state: "enabled", entitled: true, switchedOn: true },
    crm: { state: "off", entitled: true, switchedOn: false },
    inventory: { state: "locked", entitled: false, switchedOn: false },
  },
  features: { "feature.a": true, "feature.b": false, "feature.mode": "fifo" },
  limits: { "limit.users": 2, "limit.items": -1 },
  computedAt: "2026-01-01T00:00:00.000Z",
} as unknown as EntitlementSnapshot

describe("entitlement port (pure)", () => {
  it("answers modules with a reason", () => {
    expect(isModuleEffective(snap, "core" as never)).toEqual({
      effective: true,
    })
    expect(isModuleEffective(snap, "crm" as never)).toEqual({
      effective: false,
      reason: "off",
    })
    expect(isModuleEffective(snap, "inventory" as never)).toEqual({
      effective: false,
      reason: "locked",
    })
    expect(isModuleEffective(snap, "nope" as never)).toEqual({
      effective: false,
      reason: "unknown_key",
    })
  })
  it("answers features", () => {
    expect(isFeatureEffective(snap, "feature.a").effective).toBe(true)
    expect(isFeatureEffective(snap, "feature.mode").effective).toBe(true)
    expect(isFeatureEffective(snap, "feature.b")).toEqual({
      effective: false,
      reason: "off",
    })
    expect(isFeatureEffective(snap, "feature.zzz")).toEqual({
      effective: false,
      reason: "locked",
    })
  })
  it("never reads storage or document quotas as unlimited", () => {
    const s2 = { ...snap, limits: { "limit.storage_bytes": -1 } }
    expect(checkLimit(s2, "limit.storage_bytes", 0)).toMatchObject({
      allowed: false,
    })
    expect(checkLimit(s2, "limit.sales_invoices_per_month", 0)).toMatchObject({
      allowed: false,
    })
  })

  it("checks limits, -1 and missing are unlimited", () => {
    expect(limitFromSnapshot(snap, "limit.items")).toBeNull()
    expect(limitFromSnapshot(snap, "limit.none")).toBeNull()
    expect(checkLimit(snap, "limit.users", 1)).toEqual({
      allowed: true,
      limit: 2,
    })
    expect(checkLimit(snap, "limit.users", 2)).toEqual({
      allowed: false,
      limit: 2,
      current: 2,
    })
    expect(checkLimit(snap, "limit.items", 9999).allowed).toBe(true)
  })
})

describe("entitlement port accessStateForRequest seam (#2267)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(loadRequestSubscription).mockResolvedValue(null)
    vi.mocked(deriveRequestAccessState).mockImplementation(
      (input) => input.stored
    )
  })

  it("returns suspended without loading a subscription at all", async () => {
    // The short-circuit in `port.ts`, not the derived path: a stored `suspended` must be
    // answered from the snapshot alone. If a refactor moves the suspension check back
    // behind the subscription read, this fails on the call count even though the pure
    // derivation would still answer `suspended` (#2265).
    vi.mocked(getEntitlementSnapshot).mockResolvedValue({
      ...snap,
      accessState: "suspended",
    })

    const port = createEntitlementPort({} as never)
    await expect(port.accessStateForRequest("o")).resolves.toBe("suspended")

    expect(loadRequestSubscription).not.toHaveBeenCalled()
    expect(deriveRequestAccessState).not.toHaveBeenCalled()
  })

  it("loads the subscription for a permissive stored state", async () => {
    // The control that keeps the zero above honest: the same spy does register a call
    // when the stored state is one the request path has to derive.
    vi.mocked(getEntitlementSnapshot).mockResolvedValue(snap)

    const port = createEntitlementPort({} as never)
    await expect(port.accessStateForRequest("o")).resolves.toBe("full")

    expect(loadRequestSubscription).toHaveBeenCalledTimes(1)
    expect(loadRequestSubscription).toHaveBeenCalledWith({}, "o")
  })
})
