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
  it("does not render the settled marker inside the sidebar (#1157)", () => {
    // On mobile this sidebar is an unopened Sheet and never mounts, so
    // the marker lives in OrgSettingsLayout's own output instead.
    expect(renderToString(<OrgSettingsSidebar orgId="org-1" />)).not.toContain(
      "org-sidebar-settled"
    )
  })
})
