import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import { ModeSwitcherView } from "./mode-switcher-view"

describe("ModeSwitcherView (#622 slice 1)", () => {
  it("names the selected mode on the trigger, distinct from the organization switcher", () => {
    const html = renderToString(
      <ModeSwitcherView
        copy={{ label: "App mode", ariaLabel: "App mode: Sales. Switch mode" }}
        selectedLabel="Sales"
        onSelectMode={() => {}}
        options={[
          {
            modeId: "sales",
            label: "Sales",
            applicationKey: "general-business",
            active: true,
            href: "/organization/org-1/workspace?mode=sales",
          },
          {
            modeId: "inventory",
            label: "Inventory",
            applicationKey: "general-business",
            active: false,
            href: "/organization/org-1/workspace?mode=inventory",
          },
        ]}
      />
    )
    expect(html).toContain('data-testid="mode-switcher"')
    expect(html).toContain("App mode")
    expect(html).toContain("Sales")
    expect(html).toContain('aria-label="App mode: Sales. Switch mode"')
  })
})
