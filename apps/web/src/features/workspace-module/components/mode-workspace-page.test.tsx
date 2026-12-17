import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode
    className?: string
  }) => <a className={className}>{children}</a>,
}))

vi.mock("../workspace-api", () => ({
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
      ],
    },
  }),
}))

import { ModeWorkspacePage } from "./mode-workspace-page"

describe("mode workspace widgets (#736 slice 2)", () => {
  it("renders the widget label, never the raw catalog key", () => {
    const html = renderToString(<ModeWorkspacePage orgId="org-1" />)
    expect(html).toContain("Receivables")
    expect(html).toContain('title="Money customers owe"')
    expect(html).not.toContain("dashboard.receivables")
  })

  it("renders a locked destination as a signpost, not a link (#622 slice 1)", () => {
    const html = renderToString(<ModeWorkspacePage orgId="org-1" />)
    expect(html).toContain("Employees")
    expect(html).toContain('data-locked-module="hr"')
    expect(html).not.toContain("/organization/org-1/hr/employees")
  })
})
