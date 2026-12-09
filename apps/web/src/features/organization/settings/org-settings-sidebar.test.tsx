import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useLocation: () => ({ pathname: "/organization/org-1/settings/modules" }),
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@workspace/ui/blocks/app-sidebar", () => ({
  AppSidebar: () => <div data-testid="app-sidebar" />,
  SidebarBrand: () => <div />,
}))

import { OrgSettingsSidebar } from "./org-settings-sidebar"

describe("OrgSettingsSidebar", () => {
  it("renders the sidebar-settled marker for the capture harness (#1157)", () => {
    // Settings screens render this shell, not OrgDashboardSidebar; without
    // the marker here expectCaptureSettled times out on modules/features.
    // The nav is static (no queries), so settled == rendered.
    expect(renderToString(<OrgSettingsSidebar orgId="org-1" />)).toContain(
      "org-sidebar-settled"
    )
  })
})
