import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

const captured: { header?: unknown } = {}

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useLocation: () => ({ pathname: "/organization/org-1" }),
  useNavigate: () => vi.fn(),
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@workspace/ui/blocks/app-sidebar", () => ({
  AppSidebar: (props: { header?: unknown }) => {
    captured.header = props.header
    return <div data-testid="app-sidebar" />
  },
  SidebarUserMenu: () => <div />,
  WorkspaceSwitcher: () => <div data-testid="workspace-switcher" />,
}))

vi.mock("@/api", () => ({
  getGetMySidebarQueryKey: () => ["sidebar"],
  useGetMySidebar: () => ({ data: { data: [] }, isLoading: false }),
  useGetMe: () => ({
    data: { data: { name: "User", identifier: "u@example.com" } },
    isLoading: false,
  }),
  useListOrganizations: () => ({
    data: { data: { items: [{ id: "org-1", name: "Org One" }] } },
  }),
}))

vi.mock("@/features/auth/sign-out/use-sign-out-handler", () => ({
  useSignOutHandler: () => ({ submit: vi.fn() }),
}))

import { OrgDashboardSidebar } from "./org-dashboard-sidebar"

describe("OrgDashboardSidebar", () => {
  it("renders no organization switcher in the sidebar header (#1066)", () => {
    renderToString(<OrgDashboardSidebar orgId="org-1" />)
    // The navbar OrganizationSwitcher is the single org switcher; the
    // sidebar header must not render a second one.
    expect(captured.header).toBeUndefined()
  })
})
