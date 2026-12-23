import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({
    pathname: "/organization/org-1/workspace",
    search: {},
  }),
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode
    className?: string
  }) => <a className={className}>{children}</a>,
}))

vi.mock("@/features/dashboard-module", () => ({
  DashboardWidgetCard: ({
    id,
    className,
  }: {
    id: string
    className?: string
  }) => <div data-dashboard-widget={id} className={className} />,
}))

vi.mock("@/features/dashboard-module/lib", () => ({
  parseDashboardSearch: () => ({ range: "this_month", compare: true }),
}))

vi.mock("../workspace-api", () => ({
  useModePreferenceMember: () => ({
    memberId: "member-1",
    isPending: false,
    isError: false,
  }),
  useModeWorkspace: () => ({
    isPending: false,
    isError: false,
    data: {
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
              key: "main",
              label: "Main",
              destinations: [
                {
                  key: "sales.invoices",
                  label: "Invoices",
                  route: "/invoices",
                  permissionKeys: [],
                },
                {
                  key: "hr.employees",
                  label: "Employees",
                  route: "/hr/employees",
                  permissionKeys: [],
                  locked: { module: "hr", plan: "Growth" },
                },
              ],
            },
          ],
        },
      ],
      widgets: [
        {
          key: "dashboard.receivables",
          label: "Receivables",
          description: "Money customers owe",
          size: "half",
          handler: "dashboard.receivables",
          position: 0,
          access: { mode: "all", keys: ["read:sales-invoice"] },
        },
        {
          key: "custom.thing",
          label: "Custom thing",
          description: "A widget this client does not know",
          size: "wide",
          handler: "custom.thing",
          position: 1,
          access: { mode: "all", keys: [] },
        },
      ],
    },
  }),
}))

import { ModeWorkspacePage } from "./mode-workspace-page"

describe("mode workspace widgets (#736 slice 2)", () => {
  it("binds a known handler to its dashboard card at its assigned size (#622 slice 3)", () => {
    const html = renderToString(<ModeWorkspacePage orgId="org-1" />)
    expect(html).toContain('data-testid="mode-dashboard-grid"')
    expect(html).toContain('data-dashboard-widget="receivables"')
    expect(html).toContain("md:col-span-6")
    expect(html).not.toContain("widgetsPending")
  })

  it("renders an unknown handler as label and description, in response order", () => {
    const html = renderToString(<ModeWorkspacePage orgId="org-1" />)
    expect(html).toContain("Custom thing")
    expect(html).toContain("A widget this client does not know")
    expect(html).toContain("xl:col-span-8")
    expect(html.indexOf('data-dashboard-widget="receivables"')).toBeLessThan(
      html.indexOf("Custom thing")
    )
  })

  it("renders a locked destination as a signpost, not a link (#622 slice 1)", () => {
    const html = renderToString(<ModeWorkspacePage orgId="org-1" />)
    expect(html).toContain("Employees")
    expect(html).toContain('data-locked-module="hr"')
    expect(html).not.toContain("/organization/org-1/hr/employees")
  })
})
