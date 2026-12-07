import { describe, expect, it, vi } from "vitest"
import { createPermissionCheckerWorkspaceGate } from "./workspace.service.js"

/**
 * The gate adapter is one line and it was wrong once: it forwarded only the user to the role
 * module's checker and dropped the organization, so every permission resolved false, every
 * destination was filtered out and the workspace came back empty for everyone, owners included.
 * The checker reads the organization from its actor argument, so this pins that it arrives there.
 */
describe("workspace permission gate", () => {
  it("gives the checker the organization as part of the actor", async () => {
    const check = vi.fn(async () => true)
    const gate = createPermissionCheckerWorkspaceGate({ check } as never)

    await gate.check({ userId: "user-1", orgId: "org-1" }, "access:mode", "mode-1")

    expect(check).toHaveBeenCalledWith({ userId: "user-1", orgId: "org-1" }, "access:mode", {
      resourceId: "mode-1",
    })
  })
})
