import { describe, expect, it, vi } from "vitest"
import { createPermissionCheckerWorkspaceGate } from "./workspace.service.js"

/**
 * The gate adapter is two lines and its shape is easy to get backwards. The role module's checker
 * takes the member as `{ userId }` and reads the organization and the record from its third
 * argument, so the organization must travel in the context, not in the actor. Sending it as part of
 * the actor silently loses it: the checker cannot resolve an organization, answers false for every
 * key, and the workspace comes back empty for everyone, owners included. This pins the shape.
 */
describe("workspace permission gate", () => {
  it("passes the organization and the record in the checker's context", async () => {
    const check = vi.fn(async () => true)
    const gate = createPermissionCheckerWorkspaceGate({ check } as never)

    await gate.check({ userId: "user-1", orgId: "org-1" }, "access:mode", "mode-1")

    expect(check).toHaveBeenCalledWith({ userId: "user-1" }, "access:mode", {
      orgId: "org-1",
      resourceId: "mode-1",
    })
  })

  it("omits the record when there is none to scope to", async () => {
    const check = vi.fn(async () => true)
    const gate = createPermissionCheckerWorkspaceGate({ check } as never)

    await gate.check({ userId: "user-1", orgId: "org-1" }, "read:item")

    expect(check).toHaveBeenCalledWith({ userId: "user-1" }, "read:item", {
      orgId: "org-1",
      resourceId: undefined,
    })
  })
})
