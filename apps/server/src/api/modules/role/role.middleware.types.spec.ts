import { describe, expect, it } from "vitest"
import type { MiddlewareHandler } from "hono"
import type { PermissionKey } from "@avuny/contracts"

import { requirePermission, type RequirePermission } from "./role.middleware.js"

/**
 * #2107: a route's `requirePermission` dependency must accept the options form.
 *
 * `requirePermission` has always been able to narrow a check to one record through
 * `options.resourceParam`. The dependency every route declares did not: 30 of the 34 copies were
 * written as `(permission: PermissionKey) => MiddlewareHandler`, which drops the second parameter
 * at the type level, so a route could not pass `{ resourceParam }` without a cast — and nothing
 * pointed that out, because no call site had ever reached for the narrowing.
 *
 * **The assertion here is a compile-time one, and that is deliberate.** A narrowed type is
 * invisible at runtime: every call still works, and the only symptom is that the option cannot be
 * passed. So a runtime test could not catch the regression this guards against. These calls are
 * typechecked by `tsc --noEmit` in the `Typecheck & build` job — if `RequirePermission` ever
 * narrows back to one parameter, this file stops compiling and the build fails.
 */
describe("a route dependency can narrow a permission to one record (#2107)", () => {
  const key = "read:organization-user" as PermissionKey

  it("accepts the options form through the shared type", () => {
    const dep: RequirePermission = requirePermission
    const handler: MiddlewareHandler = dep(key, { resourceParam: "registerId" })
    expect(typeof handler).toBe("function")
  })

  it("still accepts the key alone, so no existing route has to change its call", () => {
    const dep: RequirePermission = requirePermission
    const handler: MiddlewareHandler = dep(key)
    expect(typeof handler).toBe("function")
  })

  it("is the shape a route's RouteDeps declares, options included", () => {
    // The same shape the route modules declare, written out here so the check does not depend on
    // any one module's interface staying identical.
    const deps: { requirePermission?: RequirePermission } = {
      requirePermission,
    }
    const handler = deps.requirePermission?.(key, { resourceParam: "saleId" })
    expect(typeof handler).toBe("function")
  })
})
