// Composition only: strings + API behavior wired into the pure ModeSwitcherView.
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import {
  routeModeState,
  modeSwitcherState,
  orgRelativePath,
  runLeaveGuards,
} from "../lib"
import { useModeWorkspace } from "../workspace-api"
import { ModeSwitcherView } from "./mode-switcher-view"
import { useClearStaleSavedMode, useRequestedMode } from "./use-requested-mode"

/**
 * The App Mode switcher in the organization shell (#622 slice 1).
 *
 * It renders only what the workspace response offers: while loading, on error, or when the member
 * has no available mode it renders nothing, because a shell control that invents modes — or that
 * fails the whole shell when one personalized response fails — is worse than no control. The
 * workspace page itself still surfaces the error state where the member went looking for it.
 *
 * Choosing a mode routes through the shell leave guards first (#624): a screen holding work that
 * leaving would destroy — the POS register's non-empty cart — registers a guard and gets its
 * preserve/park/cancel dialog before any navigation happens. With no guard registered the leave
 * proceeds immediately, exactly as a plain link would.
 */
export function ModeSwitcher({
  orgId,
  compact = false,
  quiet = false,
}: {
  orgId: string
  /** Icon-only rendering for the collapsed sidebar (#1786 follow-up). */
  compact?: boolean
  /** Quieter rendering for the sidebar head (#1804); see ModeSwitcherView. */
  quiet?: boolean
}) {
  const { t } = useTranslation("workspace")
  const location = useLocation()
  const navigate = useNavigate()
  // URL mode > saved preference > server default (#622 slice 4), one shared derivation
  // with the sidebar, marker and workspace page so their queries dedupe.
  const mode = useRequestedMode(orgId)
  const workspace = useModeWorkspace(orgId, mode.requested.mode, {
    enabled: mode.ready,
  })
  useClearStaleSavedMode(mode, workspace.isError ? undefined : workspace.data)
  const data = workspace.isError ? undefined : workspace.data
  // Deep link into another mode's route: show the route-owning mode (#1809). A shell
  // destination or a route in no mode reads as outside app modes (#1866), never the
  // last mode; choosing a mode still switches to its workspace as before.
  const state = modeSwitcherState(
    data,
    routeModeState(
      data,
      orgRelativePath(location.pathname, orgId) ?? "",
      // Explicit ?mode= entry into a pos-layout mode names it (#624); a
      // remembered selection on a shell route does not (#1866).
      mode.requested.source === "url" ? mode.requested.mode : undefined
    )
  )

  if (!state.visible) return null

  const selectMode = (modeId: string) => {
    if (
      modeId === state.selectedModeId &&
      location.pathname.endsWith("/workspace")
    )
      return
    void (async () => {
      const mayLeave = await runLeaveGuards({
        kind: "mode-switch",
        target: modeId,
      })
      if (!mayLeave) return
      // Explicit selection is the only preference write; POS writes nothing and keeps
      // the previous preference. A guard refusal above writes nothing either.
      mode.saveMode(modeId)
      await navigate({
        to: "/organization/$orgId/workspace",
        params: { orgId },
        search: { mode: modeId },
      })
    })()
  }

  return (
    <ModeSwitcherView
      compact={compact}
      quiet={quiet}
      copy={{
        label: t("switcherLabel"),
        ariaLabel: state.outsideMode
          ? t("outsideModeAria")
          : t("switcherAria").replace("{mode}", state.selectedLabel ?? ""),
      }}
      selectedLabel={state.selectedLabel ?? t("outsideMode")}
      options={state.options.map((option) => ({
        ...option,
        href: `/organization/${orgId}/workspace?mode=${encodeURIComponent(option.modeId)}`,
      }))}
      onSelectMode={selectMode}
    />
  )
}
