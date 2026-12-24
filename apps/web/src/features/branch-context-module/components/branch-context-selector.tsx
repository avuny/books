// Composition only: strings + provider state wired into the pure view.
import { useTranslation } from "react-i18next"

import { branchContextSelectorState } from "../lib"
import type { BranchContextProvider } from "../types"
import { BranchContextSelectorView } from "./branch-context-selector-view"

/**
 * The branch-context selector for the organization shell (#665 slice 1).
 *
 * Deliberately unconnected and unmounted: B1 (#658) branch contracts and B3
 * (#660) member-scope enforcement have not landed, so no provider exists yet
 * and this slice invents no endpoint to call. When they land, the shell
 * passes a provider backed by their contract and mounts this beside the
 * organization and App Mode switchers in the sidebar head — the states,
 * copy and tests here are the seam that wiring lands on.
 */
export function BranchContextSelector({
  provider,
  compact = false,
}: {
  provider: BranchContextProvider
  /** Icon-only rendering for the collapsed sidebar. */
  compact?: boolean
}) {
  const { t } = useTranslation("operational-branch")
  const state = branchContextSelectorState(provider.state)
  const selectedLabel =
    state.kind === "multiple"
      ? state.selected.label
      : state.kind === "single"
        ? state.branch.label
        : ""
  return (
    <BranchContextSelectorView
      compact={compact}
      state={state}
      onSelectBranch={provider.selectBranch}
      onRetry={provider.retry}
      copy={{
        label: t("context.label"),
        ariaLabel: t("context.aria", { branch: selectedLabel }),
        singleAriaLabel: t("context.singleAria", { branch: selectedLabel }),
        loading: t("context.loading"),
        error: t("context.error"),
        retry: t("context.retry"),
        none: t("context.none"),
        noneAriaLabel: t("context.noneAria"),
        defaultLabel: t("context.default"),
      }}
    />
  )
}
