import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

type CapturedSection = {
  id: string
  label?: string
  items: {
    id: string
    label: string
    href?: string
    muted?: boolean
    badge?: { text?: string }
  }[]
}

const captured: {
  header?: unknown
  sections?: CapturedSection[]
  loading?: boolean
  linkComponent?: (props: { href: string; children?: ReactNode }) => ReactNode
} = {}
const linkCapture: { onClick?: (event: unknown) => void; to?: string } = {}
const navigateMock = vi.hoisted(() => vi.fn())
const queryState = vi.hoisted(() => ({
  pathname: "/organization/org-1",
  sidebarLoading: false,
  meLoading: false,
  workspace: {
    isPending: false,
    isError: false,
    data: undefined as unknown,
  },
}))

const legacyHeadings = [
  {
    id: "legacy-main",
    label: "Legacy main",
    options: [
      {
        id: "legacy-items",
        label: "Legacy items",
        path: "/items",
        icon: "package",
      },
    ],
  },
]

const modeResponse = {
  orgId: "org-1",
  selectedModeId: "sales",
  fallbackApplied: false,
  availableModes: [
    {
      modeId: "sales",
      label: "Sales",
      applicationKey: "general-business",
      versionId: "v1",
      isDefault: true,
      sections: [
        {
          key: "documents",
          label: "Documents",
          destinations: [
            {
              key: "general.sales-invoices",
              label: "Sales invoices",
              route: "/sales-invoices",
              permissionKeys: ["read:sales-invoice"],
            },
            {
              key: "general.reports",
              label: "Reports",
              route: "/reports",
              permissionKeys: ["read:report"],
              locked: { module: "reports", plan: "Growth" },
            },
          ],
        },
      ],
    },
  ],
  globals: [],
  widgets: [],
  version: 1,
}

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    onClick,
  }: {
    children?: ReactNode
    to?: string
    onClick?: (event: unknown) => void
  }) => {
    linkCapture.to = to
    linkCapture.onClick = onClick
    return <a href={to}>{children}</a>
  },
  useLocation: () => ({ pathname: queryState.pathname, search: {} }),
  useNavigate: () => navigateMock,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@workspace/ui/blocks/app-sidebar", () => ({
  AppSidebar: (props: {
    header?: unknown
    sections?: CapturedSection[]
    loading?: boolean
    linkComponent?: typeof captured.linkComponent
    footer?: ReactNode
  }) => {
    captured.header = props.header
    captured.sections = props.sections
    captured.loading = props.loading
    captured.linkComponent = props.linkComponent
    return <div data-testid="app-sidebar">{props.footer}</div>
  },
  SidebarUserMenu: () => <div />,
  WorkspaceSwitcher: () => <div data-testid="workspace-switcher" />,
}))

vi.mock("@/api", () => ({
  getGetMySidebarQueryKey: () => ["sidebar"],
  useGetMySidebar: () => ({
    data: { data: legacyHeadings },
    isLoading: queryState.sidebarLoading,
  }),
  useGetMe: () => ({
    data: { data: { name: "User", identifier: "u@example.com" } },
    isLoading: queryState.meLoading,
  }),
  useListOrganizations: () => ({
    data: { data: { items: [{ id: "org-1", name: "Org One" }] } },
  }),
}))

vi.mock("@/features/workspace-module/workspace-api", () => ({
  useModePreferenceMember: () => ({
    memberId: "member-1",
    isPending: false,
    isError: false,
  }),
  useModeWorkspace: () => queryState.workspace,
}))

vi.mock("@/features/auth/sign-out/use-sign-out-handler", () => ({
  useSignOutHandler: () => ({ submit: vi.fn() }),
}))

import { registerLeaveGuard } from "@/features/workspace-module/lib"
import { OrgDashboardSidebar } from "./org-dashboard-sidebar"

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("OrgDashboardSidebar", () => {
  it("puts the organization and mode switchers in the sidebar header (#1804, supersedes #1066)", () => {
    queryState.workspace = { isPending: false, isError: false, data: undefined }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    // The owner moved the pair out of the top bar and into the head of the sidebar on 18 December
    // 2026: the sidebar is now the one place an organisation and a mode are chosen, and the top bar
    // carries search, language, theme and the user only. That reverses #1066, whose rule was "no
    // organization switcher in the sidebar header", so this assertion is inverted rather than
    // deleted - the placement is still asserted, in the direction that now holds.
    expect(captured.header).toBeDefined()
    expect((captured.header as { type?: { name?: string } }).type?.name).toBe(
      "OrgSidebarIdentity"
    )
  })

  it("does not render the settled marker inside the sidebar (#1157)", () => {
    // On mobile the sidebar is an unopened Sheet and never mounts, so the
    // marker lives in OrgDashboardLayout (OrgSidebarSettledMarker).
    queryState.sidebarLoading = false
    queryState.meLoading = false
    queryState.workspace = { isPending: false, isError: false, data: undefined }
    expect(renderToString(<OrgDashboardSidebar orgId="org-1" />)).not.toContain(
      "org-sidebar-settled"
    )
  })

  it("renders the selected mode's sections instead of the legacy sidebar (#622 slice 2)", () => {
    // A route the selected mode owns; the organization root is a shell
    // route since #1866 and shows the shell destinations instead.
    queryState.pathname = "/organization/org-1/sales-invoices"
    queryState.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse,
    }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.loading).toBe(false)
    expect(captured.sections?.map((section) => section.label)).toEqual([
      "Documents",
    ])
    expect(
      captured.sections?.[0].items.map((item) => [item.label, item.href])
    ).toEqual([
      ["Sales invoices", "/organization/org-1/sales-invoices"],
      // Locked destination: muted signpost to the modules screen, never its own route.
      ["Reports", "/organization/org-1/settings/modules"],
    ])
    expect(captured.sections?.[0].items[1].muted).toBe(true)
    expect(captured.sections?.[0].items[1].badge?.text).toBe("Growth")
  })

  it("says no app mode is selected on a page no mode owns, not that the page is unavailable (#2201)", () => {
    // /sales-returns belongs to no mode in this fixture and is not a shell route, so the sidebar
    // has no mode navigation to draw. The sidebar must say that about the mode; the page-level
    // sentence ("this page is not part of any app mode") belongs to the page component, which is
    // where it is true. Saying it here told a reader that a page rendering normally was
    // unavailable.
    queryState.pathname = "/organization/org-1/sales-returns"
    queryState.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse,
    }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.sections?.map((section) => section.label)).toEqual([
      "noModeSelected",
    ])
    expect(
      captured.sections?.[0].items.map((item) => [item.label, item.href])
    ).toEqual([["noModeHint", "/organization/org-1/workspace"]])
    expect(captured.sections?.[0].items[0].muted).toBe(true)
    // The page-level sentence must not appear in the sidebar at all (#2201).
    expect(JSON.stringify(captured.sections)).not.toContain("noModeSection")
    expect(JSON.stringify(captured.sections)).not.toContain("outsideMode")
  })

  it("shows the shell destinations, not a mode's sections, on a shell route (#1866)", () => {
    queryState.pathname = "/organization/org-1"
    queryState.workspace = {
      isPending: false,
      isError: false,
      data: {
        ...modeResponse,
        globals: [
          {
            key: "global.overview",
            label: "Overview",
            route: "/",
            permissionKeys: [],
          },
          {
            key: "global.settings",
            label: "Settings",
            route: "/settings",
            permissionKeys: [],
          },
        ],
      },
    }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.sections?.map((section) => section.label)).toEqual([
      "shellSection",
    ])
    expect(
      captured.sections?.[0].items.map((item) => [item.label, item.href])
    ).toEqual([
      ["Overview", "/organization/org-1"],
      ["Settings", "/organization/org-1/settings"],
    ])
  })

  it("falls back to the legacy sections when the workspace request fails (#622 slice 2)", () => {
    queryState.workspace = { isPending: false, isError: true, data: undefined }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.sections?.map((section) => section.label)).toEqual([
      "Legacy main",
    ])
    expect(captured.sections?.[0].items[0].href).toBe(
      "/organization/org-1/items"
    )
  })

  it("falls back to the legacy sections when no mode is available (#622 slice 2)", () => {
    queryState.workspace = {
      isPending: false,
      isError: false,
      data: { ...modeResponse, selectedModeId: "", availableModes: [] },
    }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.sections?.map((section) => section.label)).toEqual([
      "Legacy main",
    ])
  })

  it("shows the loading state, not legacy sections, while the workspace settles (#622 slice 2)", () => {
    queryState.workspace = { isPending: true, isError: false, data: undefined }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    expect(captured.loading).toBe(true)
    expect(captured.sections).toEqual([])
  })

  it("routes sidebar navigation through the leave guards (#622 slice 2)", async () => {
    queryState.workspace = {
      isPending: false,
      isError: false,
      data: modeResponse,
    }
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    const LinkComponent = captured.linkComponent
    if (!LinkComponent) throw new Error("no link component captured")

    // No guard registered: navigation proceeds.
    navigateMock.mockClear()
    renderToString(
      <LinkComponent href="/organization/org-1/sales-invoices">
        Invoices
      </LinkComponent>
    )
    linkCapture.onClick?.({
      button: 0,
      defaultPrevented: false,
      preventDefault: vi.fn(),
    })
    await settle()
    expect(navigateMock).toHaveBeenCalledWith({
      to: "/organization/org-1/sales-invoices",
    })

    // A refusing guard stops the navigation (locked signposts use the same link).
    const unregister = registerLeaveGuard(() => false)
    navigateMock.mockClear()
    renderToString(
      <LinkComponent href="/organization/org-1/settings/modules">
        Reports
      </LinkComponent>
    )
    linkCapture.onClick?.({
      button: 0,
      defaultPrevented: false,
      preventDefault: vi.fn(),
    })
    await settle()
    expect(navigateMock).not.toHaveBeenCalled()

    // A modified click bypasses the guard and keeps plain-link behaviour.
    const preventDefault = vi.fn()
    linkCapture.onClick?.({
      button: 0,
      metaKey: true,
      defaultPrevented: false,
      preventDefault,
    })
    await settle()
    expect(preventDefault).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
    unregister()
  })
})
