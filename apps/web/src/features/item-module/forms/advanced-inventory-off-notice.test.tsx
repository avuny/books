import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

import type { ModuleView } from "../../module-switch-module/module-api"

const state = vi.hoisted(() => ({ modules: [] as unknown[] }))

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    to,
    params,
  }: {
    children?: ReactNode
    className?: string
    to?: string
    params?: { orgId?: string }
  }) => (
    <a
      className={className}
      href={(to ?? "").replace("$orgId", params?.orgId ?? "")}
    >
      {children}
    </a>
  ),
}))

vi.mock("../../module-switch-module/module-api", () => ({
  useModuleData: () => ({
    isLoading: false,
    isError: false,
    modules: state.modules,
  }),
}))

import { AdvancedInventoryOffNotice } from "./advanced-inventory-off-notice"

const copy = {
  text: "Batches stay off without the module.",
  linkLabel: "Open Advanced Inventory",
}

function moduleIn(key: string, moduleState: ModuleView["state"]): ModuleView {
  return {
    key,
    state: moduleState,
    entitled: true,
    switchedOn: moduleState === "enabled",
    switchable: true,
    dependsOn: [],
  }
}

function render() {
  return renderToString(
    <AdvancedInventoryOffNotice orgId="org-1" copy={copy} />
  )
}

describe("AdvancedInventoryOffNotice (#824)", () => {
  it("names the module and links its switch when Advanced Inventory is off", () => {
    state.modules = [
      moduleIn("inventory", "enabled"),
      moduleIn("inventory_advanced", "off"),
    ]
    const html = render()
    expect(html).toContain(copy.text)
    expect(html).toContain(copy.linkLabel)
    expect(html).toContain("/organization/org-1/settings/modules")
  })

  it("says nothing when Advanced Inventory is on", () => {
    state.modules = [moduleIn("inventory_advanced", "enabled")]
    expect(render()).toBe("")
  })

  it("says nothing while the module list has not loaded", () => {
    state.modules = []
    expect(render()).toBe("")
  })
})
