import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

const navigateMock = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({
  pathname: "/organization/org-1/workspace",
  online: true,
  workspace: {
    isPending: false,
    isError: false,
    data: undefined as unknown,
  },
}))
const captured = vi.hoisted(() => ({
  frameProps: undefined as
    | {
        copy: { navLabel: string }
        modeLabel: string
        destinations: {
          key: string
          label: string
          href: string
          active?: boolean
          locked?: boolean
          badge?: string
        }[]
        onNavigateDestination?: (
          href: string,
          event: { button?: number; preventDefault: () => void }
        ) => void
      }
    | undefined,
}))

const destination = (key: string, route: string) => ({
  key,
  label: `${key} label`,
  icon: "box",
  route,
  permissionKeys: ["read:item"],
})

const modeResponse = (selectedModeId: string) => ({
  orgId: "org-1",
  applications: [],
  globals: [],
  selectedModeId,
  fallbackApplied: false,
  availableModes: [
    {
      modeId: "sales",
      label: "Sales",
      icon: "box",
      layout: "standard",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: true,
      sections: [
        {
          key: "documents",
          label: "Documents",
          icon: "box",
          destinations: [destination("general.sales-orders", "/sales-orders")],
        },
      ],
    },
    {
      modeId: "pos",
      label: "Point of Sale",
      icon: "box",
      layout: "pos",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: false,
      sections: [
        {
          key: "sell",
          label: "Sell",
          icon: "box",
          destinations: [
            destination("pos.terminal", "/pos-sales/new"),
            destination("pos.history", "/pos-sales"),
            {
              ...destination("pos.reports", "/pos-reports"),
              locked: { module: "pos", plan: "Growth" },
            },
          ],
        },
      ],
    },
  ],
  widgets: [],
  version: 1,
})

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children?: ReactNode; to?: string }) => (
    <a href={to}>{children}</a>
  ),
  useLocation: () => ({ pathname: state.pathname, search: {} }),
  useNavigate: () => navigateMock,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@workspace/ui/components/sidebar", () => ({
  SidebarProvider: ({ children }: { children?: ReactNode }) => (
    <div data-testid="sidebar-provider">{children}</div>
  ),
  SidebarInset: ({ children }: { children?: ReactNode }) => (
    <div>{children}</div>
  ),
  SidebarTrigger: () => <button data-testid="sidebar-trigger" />,
}))

vi.mock("@workspace/ui/blocks/layout/navbar", () => ({
  Navbar: ({ start, end }: { start?: ReactNode; end?: ReactNode }) => (
    <div>
      {start}
      {end}
    </div>
  ),
}))

vi.mock("@workspace/ui/blocks/buttons/mode-switcher-btn", () => ({
  default: () => <span data-testid="theme-button" />,
}))

vi.mock("@workspace/ui/components/button", () => ({
  buttonVariants: () => "",
}))

vi.mock("@workspace/ui/lib/utils", () => ({
  cn: (...parts: unknown[]) => parts.filter(Boolean).join(" "),
}))

vi.mock("@/components/buttons/dashboard-button", () => ({
  default: () => <span data-testid="dashboard-button" />,
}))
vi.mock("@/components/buttons/home-button", () => ({
  HomeButton: () => <span data-testid="home-button" />,
}))
vi.mock("@/components/buttons/language-button", () => ({
  LanguageSwitcherButton: () => <span data-testid="language-button" />,
}))
vi.mock("@/components/buttons/user-button", () => ({
  UserButtonContainer: () => <span data-testid="user-button" />,
}))
vi.mock("@/features/billing-module", () => ({
  BillingBanner: () => <span data-testid="billing-banner" />,
}))

vi.mock("@/features/workspace-module/workspace-api", () => ({
  useModePreferenceMember: () => ({
    memberId: "member-1",
    isPending: false,
    isError: false,
  }),
  useModeWorkspace: () => state.workspace,
}))

vi.mock("@/features/workspace-module/components/use-online-status", () => ({
  useOnlineStatus: () => state.online,
}))

vi.mock("@/features/workspace-module/components/mode-switcher", () => ({
  ModeSwitcher: () => <span data-testid="mode-switcher" />,
}))

// The pure view has its own test; here its props are captured so the
// container's wiring (destinations, exit, guard routing) can be asserted.
vi.mock("@/features/workspace-module/components/pos-frame-view", () => ({
  PosFrameView: (props: {
    copy: { navLabel: string }
    modeLabel: string
    destinations: never[]
    exitControl?: ReactNode
    statusSlot?: ReactNode
    personControls?: ReactNode
    banner?: ReactNode
    onNavigateDestination?: never
    children?: ReactNode
  }) => {
    captured.frameProps = props as typeof captured.frameProps
    return (
      <div data-testid="pos-frame">
        <span>{props.modeLabel}</span>
        <span>{props.statusSlot}</span>
        {props.exitControl}
        {props.personControls}
        {props.banner}
        <main>{props.children}</main>
      </div>
    )
  },
}))

vi.mock("./org-dashboard-sidebar", () => ({
  OrgDashboardSidebar: () => <div data-testid="org-dashboard-sidebar" />,
}))

vi.mock("../org-sidebar-settled-marker", () => ({
  OrgSidebarSettledMarker: () => <span data-testid="org-sidebar-settled" />,
}))

import { registerLeaveGuard } from "@/features/workspace-module/lib"
import { OrgDashboardLayout } from "./org-dashboard-layout"

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

const render = () =>
  renderToString(
    <OrgDashboardLayout orgId="org-1">
      <p>Page content</p>
    </OrgDashboardLayout>
  )

describe("OrgDashboardLayout (#624 shell slice 1)", () => {
  it("renders the standard sidebar tree for a standard mode", () => {
    state.pathname = "/organization/org-1/workspace"
    state.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse("sales"),
    }
    const html = render()
    expect(html).toContain('data-testid="org-dashboard-sidebar"')
    expect(html).toContain('data-testid="sidebar-trigger"')
    expect(html).toContain('data-testid="org-sidebar-settled"')
    expect(html).toContain("Page content")
    expect(html).not.toContain('data-testid="pos-frame"')
  })

  it("renders the POS frame, no sidebar, for a pos-layout mode", () => {
    state.pathname = "/organization/org-1/pos-sales/new"
    state.online = true
    state.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse("pos"),
    }
    const html = render()
    expect(html).toContain('data-testid="pos-frame"')
    expect(html).toContain("Point of Sale")
    expect(html).not.toContain('data-testid="org-dashboard-sidebar"')
    expect(html).not.toContain('data-testid="sidebar-provider"')
    expect(html).not.toContain('data-testid="sidebar-trigger"')
    expect(html).not.toContain('data-testid="home-button"')
    // Exit, person controls, banner, settled marker and page all survive.
    expect(html).toContain('data-testid="mode-switcher"')
    expect(html).toContain('data-testid="user-button"')
    expect(html).toContain('data-testid="language-button"')
    expect(html).toContain('data-testid="theme-button"')
    expect(html).toContain('data-testid="billing-banner"')
    expect(html).toContain('data-testid="org-sidebar-settled"')
    expect(html).toContain("Page content")
    expect(html).toContain("posFrameOnline")

    expect(captured.frameProps?.destinations).toEqual([
      {
        key: "sell-pos.terminal-0",
        label: "pos.terminal label",
        href: "/organization/org-1/pos-sales/new",
        active: true,
      },
      {
        key: "sell-pos.history-1",
        label: "pos.history label",
        href: "/organization/org-1/pos-sales",
        active: false,
      },
      {
        key: "sell-pos.reports-2",
        label: "pos.reports label",
        href: "/organization/org-1/settings/modules",
        locked: true,
        badge: "Growth",
      },
    ])
  })

  it("shows the offline status copy when the browser is offline", () => {
    state.pathname = "/organization/org-1/pos-sales/new"
    state.online = false
    state.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse("pos"),
    }
    expect(render()).toContain("posFrameOffline")
    state.online = true
  })

  it("keeps the standard tree while the workspace is pending or errored", () => {
    state.pathname = "/organization/org-1/pos-sales/new"
    state.workspace = { isPending: true, isError: false, data: undefined }
    expect(render()).toContain('data-testid="org-dashboard-sidebar"')
    expect(render()).not.toContain('data-testid="pos-frame"')

    state.workspace = { isPending: false, isError: true, data: undefined }
    expect(render()).toContain('data-testid="org-dashboard-sidebar"')
    expect(render()).not.toContain('data-testid="pos-frame"')
  })

  it("routes frame destination clicks through the leave guards", async () => {
    state.pathname = "/organization/org-1/pos-sales/new"
    state.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse("pos"),
    }
    render()
    const onNavigate = captured.frameProps?.onNavigateDestination
    if (!onNavigate) throw new Error("no destination handler captured")
    const href = "/organization/org-1/pos-sales"

    // A refusing guard (the POS cart's preserve/park/cancel) stops the leave.
    const unregister = registerLeaveGuard(() => false)
    navigateMock.mockClear()
    onNavigate(href, { button: 0, preventDefault: vi.fn() })
    await settle()
    expect(navigateMock).not.toHaveBeenCalled()
    unregister()

    // No guard: navigation proceeds, exactly as a plain link would.
    onNavigate(href, { button: 0, preventDefault: vi.fn() })
    await settle()
    expect(navigateMock).toHaveBeenCalledWith({ to: href })

    // A modified click bypasses the guards and keeps plain-link behaviour.
    const preventDefault = vi.fn()
    navigateMock.mockClear()
    onNavigate(href, { button: 0, preventDefault, ctrlKey: true } as never)
    await settle()
    expect(preventDefault).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })
})
