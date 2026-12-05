import { describe, expect, it } from "vitest"
import { PLATFORM_BUILTIN_ROLES } from "@avuny/contracts/platform-admin"
import { PLATFORM_BUSINESS_APPLICATION_ROUTE_ACCESS } from "./platform-business-application.permissions.js"

/**
 * #734: every assignment route is gated by a key the built-in super_admin (the
 * owner role) holds, so the owner can succeed, not only be denied for others.
 * super_admin is defined as every registry key, synced by syncPlatformRoles.
 */
describe("organization assignment route permissions", () => {
  it("are all held by the built-in super_admin role", () => {
    const superAdmin = PLATFORM_BUILTIN_ROLES.find(
      (r) => r.key === "super_admin"
    )!
    const keys = Object.entries(PLATFORM_BUSINESS_APPLICATION_ROUTE_ACCESS)
      .filter(([route]) => route.includes("/platform-organizations/"))
      .map(([, access]) => access as string)
    expect(keys).toHaveLength(4)
    for (const key of keys) expect(superAdmin.permissions).toContain(key)
  })
})
