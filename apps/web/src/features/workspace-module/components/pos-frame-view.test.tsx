import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import { PosFrameView } from "./pos-frame-view"

const render = () =>
  renderToString(
    <PosFrameView
      copy={{ navLabel: "Point of Sale destinations" }}
      modeLabel="Point of Sale"
      destinations={[
        {
          key: "sell-pos.terminal",
          label: "Terminal",
          href: "/organization/org-1/pos-sales/new",
          active: true,
        },
        {
          key: "sell-pos.history",
          label: "History",
          href: "/organization/org-1/pos-sales",
        },
        {
          key: "sell-pos.reports",
          label: "Reports",
          // Signpost target, never the locked destination's own route.
          href: "/organization/org-1/settings/modules",
          locked: true,
          badge: "Growth",
        },
      ]}
      exitControl={<span data-testid="exit-control">Switch mode</span>}
      statusSlot={<span>Online</span>}
      personControls={<span data-testid="person-controls" />}
      banner={<span data-testid="banner" />}
    >
      <p>Register page</p>
    </PosFrameView>
  )

describe("PosFrameView (#624 shell slice 1)", () => {
  it("renders the frame with the mode name and destination hrefs", () => {
    const html = render()
    expect(html).toContain('data-testid="pos-frame"')
    expect(html).toContain("Point of Sale")
    expect(html).toContain('href="/organization/org-1/pos-sales/new"')
    expect(html).toContain('href="/organization/org-1/pos-sales"')
    expect(html).toContain("Register page")
  })

  it("names the destination nav from copy", () => {
    expect(render()).toContain('aria-label="Point of Sale destinations"')
  })

  it("marks only the active destination as the current page", () => {
    const html = render()
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain(
      'href="/organization/org-1/pos-sales/new" aria-current="page"'
    )
  })

  it("renders a locked destination as a signpost, never its own route", () => {
    const html = render()
    expect(html).toContain('href="/organization/org-1/settings/modules"')
    expect(html).not.toContain("/pos-reports")
    expect(html).toContain("Growth")
    expect(html).toContain('data-locked="true"')
  })

  it("renders the exit, status, person and banner slots", () => {
    const html = render()
    expect(html).toContain('data-testid="exit-control"')
    expect(html).toContain('aria-live="polite"')
    expect(html).toContain("Online")
    expect(html).toContain('data-testid="person-controls"')
    expect(html).toContain('data-testid="banner"')
  })

  it("renders no sidebar markup", () => {
    expect(render()).not.toContain("data-sidebar")
  })
})
