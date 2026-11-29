import { describe, expect, it } from "vitest"
import { MODULES } from "@avuny/contracts/modules"
import { getRegistryView } from "./platform-registry.service.js"

describe("registry view", () => {
  const view = getRegistryView()

  it("lists every registry module with its actions", () => {
    expect(view.modules.map((m) => m.key).sort()).toEqual(
      Object.keys(MODULES).sort()
    )
    const withActions = view.modules.find((m) => m.actions.length > 0)!
    expect(withActions.actions[0]).toHaveProperty("grantable")
  })

  it("keeps grantable and logged actions apart", () => {
    const all = view.modules.flatMap((m) => m.actions)
    expect(all.some((a) => a.grantable && a.event === null)).toBe(true)
  })

  it("lists the sidebar groups and platform permissions", () => {
    expect(view.groups.length).toBeGreaterThan(0)
    expect(
      view.platformModules.find((m) => m.key === "platform-plan")?.actions
    ).toContain("publish")
  })
})
