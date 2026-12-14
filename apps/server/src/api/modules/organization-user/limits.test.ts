import type { EntitlementPort } from "@avuny/entitlements"
import { describe, expect, it } from "vitest"

import { createEntitlementLimits } from "./limits.js"

const port = (limits: Record<string, number | null>) =>
  ({
    limitOf: async (_org: string, key: string) => limits[key] ?? null,
  }) as unknown as EntitlementPort

describe("entitlement member limits", () => {
  it("reads managed users from limit.users", async () => {
    const l = createEntitlementLimits(port({ "limit.users": 5 }))
    expect(await l.getMax("o", "managedUsers")).toBe(5)
  })
  it("treats a missing or unlimited value as no cap", async () => {
    const l = createEntitlementLimits(port({}))
    expect(await l.getMax("o", "managedUsers")).toBeNull()
  })
  it("has no cap for portal users until a key exists", async () => {
    const l = createEntitlementLimits(port({ "limit.users": 1 }))
    expect(await l.getMax("o", "portalUsers")).toBeNull()
  })
})
