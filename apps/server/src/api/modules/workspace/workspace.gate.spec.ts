import { describe, expect, it, vi } from "vitest"
import { createPermissionResolverWorkspaceGate } from "./workspace.service.js"

/**
 * The gate is one resolve per request, then every key evaluated in memory against the same
 * statements. The shape is easy to get backwards and expensive when it is: a per-key call re-enters
 * the resolver for every key, on the endpoint every screen load calls. These cases pin both halves,
 * the single read and the answer each entry gets.
 */
describe("workspace permission gate", () => {
  it("resolves the member once and answers every entry from that one read", async () => {
    const resolve = vi.fn(async () => ({ kind: "owner" as const }))
    const gate = createPermissionResolverWorkspaceGate({ resolve } as never)

    const session = await gate.open({ userId: "user-1", orgId: "org-1" })
    const granted = session.allowed([
      { entry: "access:mode#mode-1", key: "access:mode", resourceId: "mode-1" },
      { entry: "read:item", key: "read:item" },
      { entry: "read:sales_order", key: "read:sales_order" },
    ])

    expect(resolve).toHaveBeenCalledTimes(1)
    expect(resolve).toHaveBeenCalledWith("org-1", "user-1")
    expect([...granted.entries()]).toEqual([
      ["access:mode#mode-1", true],
      ["read:item", true],
      ["read:sales_order", true],
    ])
  })

  it("answers false for every entry when the member holds nothing", async () => {
    const resolve = vi.fn(async () => ({ kind: "none" as const }))
    const gate = createPermissionResolverWorkspaceGate({ resolve } as never)

    const session = await gate.open({ userId: "stranger", orgId: "org-1" })
    const granted = session.allowed([
      { entry: "access:mode#mode-1", key: "access:mode", resourceId: "mode-1" },
      { entry: "read:item", key: "read:item" },
    ])

    expect(session.isManagedMember).toBe(false)
    expect(granted.get("access:mode#mode-1")).toBe(false)
    expect(granted.get("read:item")).toBe(false)
  })

  it("scopes a mode key to its record and grants nothing that no statement covers", async () => {
    const resolve = vi.fn(async () => ({
      kind: "member" as const,
      orgUserId: "member-1",
      statements: [
        { effect: "allow" as const, resource: "mode" as const, action: "access" as const, resourceId: "mode-1" },
        { effect: "deny" as const, resource: "mode" as const, action: "access" as const, resourceId: "mode-2" },
      ],
    }))
    const gate = createPermissionResolverWorkspaceGate({ resolve } as never)

    const session = await gate.open({ userId: "user-1", orgId: "org-1" })
    const granted = session.allowed([
      { entry: "access:mode#mode-1", key: "access:mode", resourceId: "mode-1" },
      { entry: "access:mode#mode-2", key: "access:mode", resourceId: "mode-2" },
      { entry: "read:item", key: "read:item" },
    ])

    expect(resolve).toHaveBeenCalledTimes(1)
    expect(granted.get("access:mode#mode-1")).toBe(true)
    expect(granted.get("access:mode#mode-2")).toBe(false)
    expect(granted.get("read:item")).toBe(false)
  })
})
