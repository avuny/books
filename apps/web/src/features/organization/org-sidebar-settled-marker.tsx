import { useTranslation } from "react-i18next"

import { getGetMySidebarQueryKey, useGetMe, useGetMySidebar } from "@/api"
import {
  useClearStaleSavedMode,
  useRequestedMode,
} from "@/features/workspace-module/components/use-requested-mode"
import { useModeWorkspace } from "@/features/workspace-module/workspace-api"

/**
 * Capture/readiness marker (#1157), rendered by OrgDashboardLayout
 * outside the Sidebar: on mobile the sidebar body is a Sheet whose
 * content only mounts when opened, so a marker inside the sidebar
 * never exists on a phone viewport and the capture harness times out.
 * Same query keys as OrgDashboardSidebar and the ModeSwitcher, so React
 * Query dedupes them — no extra request. Present only once the legacy
 * sidebar query, the mode-workspace query (#622 slice 2: the sidebar
 * shows a skeleton until it settles, then mode sections or the legacy
 * fallback) and the footer user query have settled — including a
 * workspace error or an empty mode list, which settle into the legacy
 * fallback — never while any of them is loading.
 */
export function OrgSidebarSettledMarker({ orgId }: { orgId: string }) {
  const { i18n } = useTranslation("organization")
  const currentLang = i18n.language ?? "en"
  const { isLoading } = useGetMySidebar(orgId, {
    query: {
      queryKey: [...getGetMySidebarQueryKey(orgId), currentLang],
    },
  })
  // Same shared mode derivation as the sidebar/switcher (#622 slice 4), so the marker
  // waits for the preference-resolved workspace query, not a default-mode flash.
  const mode = useRequestedMode(orgId)
  const workspace = useModeWorkspace(orgId, mode.requested.mode, {
    enabled: mode.ready,
  })
  useClearStaleSavedMode(mode, workspace.isError ? undefined : workspace.data)
  const { isLoading: isMeLoading } = useGetMe()
  if (isLoading || workspace.isPending || isMeLoading) return null
  return <span hidden data-testid="org-sidebar-settled" />
}
