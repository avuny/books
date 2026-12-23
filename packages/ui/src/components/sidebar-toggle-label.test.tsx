// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { SidebarProvider, SidebarRail, SidebarTrigger } from "./sidebar.js"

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
 * #2051: the Arabic shell showed "Toggle Sidebar" in English because the
 * trigger/rail labels were literals in this package, which has no i18n
 * path. The app now passes the localized label into SidebarProvider.
 */
describe("sidebar toggle label (#2051)", () => {
  it("uses the label passed into the provider for trigger and rail", () => {
    render(
      <SidebarProvider toggleLabel="تبديل الشريط الجانبي">
        <SidebarTrigger />
        <SidebarRail />
      </SidebarProvider>
    )
    expect(screen.getByText("تبديل الشريط الجانبي")).toBeTruthy()
    const rail = screen.getByLabelText("تبديل الشريط الجانبي")
    expect(rail.getAttribute("title")).toBe("تبديل الشريط الجانبي")
    expect(screen.queryByText("Toggle Sidebar")).toBeNull()
  })

  it("defaults to the previous English label when none is passed", () => {
    render(
      <SidebarProvider>
        <SidebarTrigger />
        <SidebarRail />
      </SidebarProvider>
    )
    expect(screen.getByText("Toggle Sidebar")).toBeTruthy()
    expect(screen.getByLabelText("Toggle Sidebar")).toBeTruthy()
  })
})
