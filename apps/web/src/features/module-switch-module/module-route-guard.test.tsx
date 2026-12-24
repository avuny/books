import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

import type { ModuleState, ModuleView } from "./module-api"

const state = vi.hoisted(() => ({
  pathname: "/organization/org-1/customers",
  modules: [] as unknown[],
  isLoading: false,
  isError: false,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    // Renders the interpolation, so a panel that forgets the module name fails here.
    t: (key: string, options?: { module?: string }) =>
      options?.module ? `${key}:${options.module}` : key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: state.pathname }),
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode
    className?: string
  }) => <a className={className}>{children}</a>,
}))

vi.mock("./module-api", () => ({
  useModuleData: () => ({
    isLoading: state.isLoading,
    isError: state.isError,
    modules: state.modules,
  }),
}))

import { ModuleRouteGuard } from "./module-route-guard"

function moduleIn(moduleState: ModuleState, entitled = true): ModuleView {
  return {
    key: "sales",
    state: moduleState,
    entitled,
    switchedOn: moduleState === "enabled",
    switchable: true,
    dependsOn: ["inventory"],
  }
}

function render(): string {
  return renderToString(
    <ModuleRouteGuard orgId="org-1">
      <p>THE SCREEN</p>
    </ModuleRouteGuard>
  )
}

function reset() {
  state.pathname = "/organization/org-1/customers"
  state.modules = [moduleIn("enabled")]
  state.isLoading = false
  state.isError = false
}

describe("ModuleRouteGuard (#1080)", () => {
  it("renders a screen whose module is enabled", () => {
    reset()
    const html = render()
    expect(html).toContain("THE SCREEN")
    expect(html).not.toContain("module-locked-state")
  })

  it("fails open while the modules read is in flight", () => {
    reset()
    state.isLoading = true
    state.modules = []
    const html = render()
    expect(html).toContain("THE SCREEN")
    expect(html).not.toContain("module-locked-state")
  })

  it("fails open when the modules read failed", () => {
    reset()
    state.isError = true
    state.modules = []
    const html = render()
    expect(html).toContain("THE SCREEN")
    expect(html).not.toContain("module-locked-state")
  })

  it("fails open when the answer does not carry this module", () => {
    reset()
    state.modules = [moduleIn("enabled")]
    state.modules = [
      {
        ...moduleIn("enabled"),
        key: "inventory",
        state: "off",
        switchedOn: false,
      },
    ]
    const html = render()
    expect(html).toContain("THE SCREEN")
    expect(html).not.toContain("module-locked-state")
  })

  it("leaves an unguarded screen alone", () => {
    reset()
    state.pathname = "/organization/org-1/settings/modules"
    state.modules = [moduleIn("off")]
    const html = render()
    expect(html).toContain("THE SCREEN")
    expect(html).not.toContain("module-locked-state")
  })

  it("replaces the screen when the module is switched off", () => {
    reset()
    state.modules = [moduleIn("off")]
    const html = render()
    expect(html).not.toContain("THE SCREEN")
    expect(html).toContain('data-testid="module-locked-state"')
    expect(html).toContain('data-module="sales"')
    expect(html).toContain('data-state="off"')
    // The panel names the module, in the reader's language, and points at the one screen
    // that changes the answer.
    expect(html).toContain("modules.gate.offTitle:Sales")
    expect(html).toContain("modules.gate.action")
  })

  it("replaces the screen when the plan does not include the module", () => {
    reset()
    state.modules = [moduleIn("locked", false)]
    const html = render()
    expect(html).not.toContain("THE SCREEN")
    expect(html).toContain('data-state="locked"')
    expect(html).toContain("modules.gate.lockedTitle:Sales")
  })

  it("replaces the screen when a dependency keeps the module blocked", () => {
    reset()
    state.modules = [moduleIn("blocked_by_dependency")]
    const html = render()
    expect(html).not.toContain("THE SCREEN")
    expect(html).toContain('data-state="blocked_by_dependency"')
    expect(html).toContain("modules.blockedBy:inventory")
  })

  it("renders a party screen while either side of the union is effective (#1251)", () => {
    reset()
    state.pathname = "/organization/org-1/vendors"
    state.modules = [
      moduleIn("enabled"),
      { ...moduleIn("off"), key: "purchasing", switchedOn: false },
    ]
    expect(render()).toContain("THE SCREEN")
    // Both sides refused: the panel replaces the screen.
    state.modules = [
      moduleIn("off"),
      { ...moduleIn("off"), key: "purchasing", switchedOn: false },
    ]
    const html = render()
    expect(html).not.toContain("THE SCREEN")
    expect(html).toContain('data-testid="module-locked-state"')
  })

  it("still renders a module that is winding down or frozen, because reads stay open", () => {
    reset()
    state.modules = [moduleIn("winding_down")]
    expect(render()).toContain("THE SCREEN")
    reset()
    state.modules = [moduleIn("frozen")]
    expect(render()).toContain("THE SCREEN")
    // The real shape of a lapsed organization (#1973): the module is winding down *and* no longer
    // entitled, because the subscription that entitled it has ended. The screen still renders -
    // the customer must be able to see and export their data - and the request path refuses writes.
    reset()
    state.modules = [{ ...moduleIn("winding_down"), entitled: false }]
    expect(render()).toContain("THE SCREEN")
  })
})
