import { useTranslation } from "react-i18next"

import { getGetMySidebarQueryKey, useGetMe, useGetMySidebar } from "@/api"

/**
 * Capture/readiness marker (#1157), rendered by OrgDashboardLayout
 * outside the Sidebar: on mobile the sidebar body is a Sheet whose
 * content only mounts when opened, so a marker inside the sidebar
 * never exists on a phone viewport and the capture harness times out.
 * Same query key as OrgDashboardSidebar, so React Query dedupes it —
 * no extra request. Present only once the sidebar query and the footer
 * user query have settled (including a legitimate empty sidebar),
 * never while either is loading.
 */
export function OrgSidebarSettledMarker({ orgId }: { orgId: string }) {
  const { i18n } = useTranslation("organization")
  const currentLang = i18n.language ?? "en"
  const { isLoading } = useGetMySidebar(orgId, {
    query: {
      queryKey: [...getGetMySidebarQueryKey(orgId), currentLang],
    },
  })
  const { isLoading: isMeLoading } = useGetMe()
  if (isLoading || isMeLoading) return null
  return <span hidden data-testid="org-sidebar-settled" />
}
