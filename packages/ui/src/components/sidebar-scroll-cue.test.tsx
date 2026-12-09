// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { SidebarContent, SidebarProvider } from "./sidebar.js"

beforeAll(() => {
  // jsdom has no matchMedia, which the shadcn sidebar provider reads.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
})

afterEach(cleanup)

/**
 * #1068: an overflowing sidebar nav must read as continuing below the
 * footer fold — a scrollbar thumb visible at rest plus bottom padding so
 * the last row is not cut exactly at the footer's top border.
 */
describe("sidebar scroll cue (#1068)", () => {
  it("pads the scroll content bottom so no row is cut at the fold", () => {
    const { container } = render(
      <SidebarProvider>
        <SidebarContent>
          <div>nav</div>
        </SidebarContent>
      </SidebarProvider>
    )
    const content = container.querySelector('[data-slot="sidebar-content"]')
    expect(content?.className).toContain("sidebar-scrollbar")
    expect(content?.className).toContain("pb-3")
  })

  it("keeps the sidebar scrollbar thumb visible at rest", () => {
    const css = readFileSync(
      join(process.cwd(), "src/styles/globals.css"),
      "utf8"
    )
    const utility = css.match(/@utility sidebar-scrollbar \{([^}]*)\}/)?.[1]
    expect(utility).toContain("scrollbar-color: oklch(1 0 0 / 40%)")
    expect(css).toContain(
      ".sidebar-scrollbar::-webkit-scrollbar-thumb {\n    background: oklch(1 0 0 / 40%);"
    )
  })
})
