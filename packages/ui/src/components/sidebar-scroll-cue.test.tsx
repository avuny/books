// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
  shouldShowSidebarFoldCue,
  SidebarContent,
  SidebarProvider,
} from "./sidebar.js"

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

  it("shows the capturable fold cue only while more nav is below", () => {
    // Not scrollable: no cue.
    expect(
      shouldShowSidebarFoldCue({
        scrollHeight: 400,
        clientHeight: 400,
        scrollTop: 0,
      })
    ).toBe(false)
    // Scrollable, at top (the captured state): cue paints at the fold.
    expect(
      shouldShowSidebarFoldCue({
        scrollHeight: 800,
        clientHeight: 400,
        scrollTop: 0,
      })
    ).toBe(true)
    // Scrolled to bottom: nothing more below, cue hides.
    expect(
      shouldShowSidebarFoldCue({
        scrollHeight: 800,
        clientHeight: 400,
        scrollTop: 400,
      })
    ).toBe(false)
  })

  it("renders a gradient fold cue overlay inside the content", () => {
    const { container } = render(
      <SidebarProvider>
        <SidebarContent>
          <div>nav</div>
        </SidebarContent>
      </SidebarProvider>
    )
    const cue = container.querySelector('[data-slot="sidebar-fold-cue"]')
    expect(cue).not.toBeNull()
    expect(cue?.className).toContain("bg-gradient-to-b")
    expect(cue?.className).toContain("pointer-events-none")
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
