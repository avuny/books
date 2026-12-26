// Composition only: strings + provider state wired into the pure view.
import { useTranslation } from "react-i18next"

import { branchColumnState, branchFilterViewState } from "../lib"
import type { BranchColumnValue, BranchFilterProvider } from "../types"
import { BranchColumnBadge, BranchFilterView } from "./branch-filter-view"

/**
 * Per-module branch filter (#665 slice 3), deliberately unconnected and
 * unmounted: B4 (#661) / B5 (#662–#664) per-module branch reads have not
 * landed, so no provider exists yet and this slice invents no endpoint or
 * query parameter. When they land, each module list passes a provider
 * backed by its server-scoped read — all-branches vs single-branch states
 * here are the seam that wiring lands on. The filter is display context;
 * the server scopes records and aggregates regardless.
 */
export function BranchFilter({ provider }: { provider: BranchFilterProvider }) {
  const { t } = useTranslation("operational-branch")
  return (
    <BranchFilterView
      state={branchFilterViewState(provider.state)}
      onSelect={provider.selectFilter}
      onRetry={provider.retry}
      copy={{
        label: t("filter.label"),
        all: t("filter.all"),
        loading: t("filter.loading"),
        error: t("filter.error"),
        retry: t("filter.retry"),
        permissionDenied: t("filter.permissionDenied"),
        empty: t("filter.empty"),
        singleAria: (branch) => t("filter.singleAria", { branch }),
        optionAria: (branch) => t("filter.optionAria", { branch }),
      }}
    />
  )
}

/** Branch column/badge for one record, copy wired from the same namespace. */
export function BranchColumn({ value }: { value: BranchColumnValue }) {
  const { t } = useTranslation("operational-branch")
  return (
    <BranchColumnBadge
      state={branchColumnState(value)}
      copy={{
        unassigned: t("filter.unassigned"),
        viaWarehouse: (warehouse) => t("filter.viaWarehouse", { warehouse }),
      }}
    />
  )
}
