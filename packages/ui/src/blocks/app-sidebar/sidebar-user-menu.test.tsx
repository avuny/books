// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import { SidebarProvider } from "@workspace/ui/components/sidebar"

import { SidebarUserMenu } from "./sidebar-user-menu.js"

beforeAll(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
})

afterAll(() => {
  vi.unstubAllGlobals()
})

afterEach(cleanup)

describe("SidebarUserMenu", () => {
  it("opens the dropdown menu without MenuGroupContext errors", () => {
    const onSignOut = vi.fn()

    render(
      <SidebarProvider>
        <SidebarUserMenu
          user={{ name: "Ada Lovelace", email: "ada@example.com" }}
          actions={[
            { id: "settings", label: "Settings", href: "/settings" },
            {
              id: "sign-out",
              label: "Sign out",
              destructive: true,
              separatorBefore: true,
              onSelect: onSignOut,
            },
          ]}
        />
      </SidebarProvider>
    )

    fireEvent.click(screen.getByRole("button", { name: /Ada Lovelace/i }))

    expect(screen.getByRole("menu")).toBeTruthy()
    expect(screen.getByRole("menuitem", { name: "Sign out" })).toBeTruthy()
  })
})
