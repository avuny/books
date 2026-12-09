import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"

const queryState = vi.hoisted(() => ({ sidebarLoading: false, meLoading: false }))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@/api", () => ({
  getGetMySidebarQueryKey: () => ["sidebar"],
  useGetMySidebar: () => ({ data: { data: [] }, isLoading: queryState.sidebarLoading }),
  useGetMe: () => ({ data: { data: {} }, isLoading: queryState.meLoading }),
}))

import { OrgSidebarSettledMarker } from "./org-sidebar-settled-marker"

describe("OrgSidebarSettledMarker", () => {
  it("renders only after sidebar and user queries resolve (#1157)", () => {
    // Rendered by the layout outside the Sidebar, so it exists on mobile
    // too, where the sidebar Sheet content never mounts.
    queryState.sidebarLoading = true
    queryState.meLoading = false
    expect(renderToString(<OrgSidebarSettledMarker orgId="org-1" />)).not.toContain(
      "org-sidebar-settled"
    )
    queryState.sidebarLoading = false
    queryState.meLoading = true
    expect(renderToString(<OrgSidebarSettledMarker orgId="org-1" />)).not.toContain(
      "org-sidebar-settled"
    )
    // Settled, including the legitimate empty sidebar result mocked above.
    queryState.meLoading = false
    expect(renderToString(<OrgSidebarSettledMarker orgId="org-1" />)).toContain(
      "org-sidebar-settled"
    )
  })
})
