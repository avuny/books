import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import { ModeSwitcherView } from "./mode-switcher-view"
// The source itself, the way mode-catalog-url.test.ts reads the route: the menu is closed in every render, so the
// shape of the file is what a unit test can check.
import componentSource from "./mode-switcher-view.tsx?raw"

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

// #1711: Base UI throws "MenuGroupContext is missing" when a Menu.Label renders outside a Menu.Group, and the
// shell's error boundary then replaces the page. The menu is closed in every renderToString test, so the shape of
// the source is the only thing a unit test can check - and it is the thing that broke.
describe("ModeSwitcherView menu structure (#1711)", () => {
  it("renders the menu label inside a group", () => {
    const label = componentSource.indexOf("<DropdownMenuLabel")
    const group = componentSource.lastIndexOf("<DropdownMenuGroup", label)
    const groupEnd = componentSource.indexOf("</DropdownMenuGroup>", group)
    expect(label).toBeGreaterThan(-1)
    expect(group).toBeGreaterThan(-1)
    expect(label).toBeGreaterThan(group)
    expect(groupEnd).toBeGreaterThan(label)
  })
})
