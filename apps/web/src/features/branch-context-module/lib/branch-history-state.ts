// Pure derivation for the Settings audit/history seam (#665 slice 6).
import type { BranchHistoryEntry, BranchHistoryProvider } from "../types"

export type BranchHistoryRow = {
  entry: BranchHistoryEntry
  /**
   * The platform recorded no previous value for at least one change on
   * this entry (or no changes at all): the view says so plainly instead
   * of implying the previous value is known (#914 principle 5).
   */
  previousValueMissing: boolean
  /** `occurredAt` did not parse: shown last, never silently re-dated. */
  timeUnknown: boolean
}

export type BranchHistoryViewState = {
  branchLabel: string
  branchCode?: string
  status: BranchHistoryProvider["state"]["status"]
  /** Newest first; entries with an unparseable time sort last. */
  rows: BranchHistoryRow[]
  isEmpty: boolean
  canLoadMore: boolean
  loadingMore: boolean
  canRetry: boolean
}

function timeOf(entry: BranchHistoryEntry): number {
  const parsed = Date.parse(entry.occurredAt)
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed
}

export function branchHistoryViewState(
  provider: BranchHistoryProvider
): BranchHistoryViewState {
  const { state } = provider
  const entries = state.status === "ready" ? state.entries : []
  const rows = [...entries]
    .sort((a, b) => timeOf(b) - timeOf(a))
    .map((entry) => ({
      entry,
      previousValueMissing:
        (entry.changes ?? []).length === 0 ||
        (entry.changes ?? []).some(
          (change) => change.previousValue === undefined
        ),
      timeUnknown: timeOf(entry) === Number.NEGATIVE_INFINITY,
    }))
  return {
    branchLabel: provider.branch.label,
    branchCode: provider.branch.code,
    status: state.status,
    rows,
    isEmpty: state.status === "ready" && rows.length === 0,
    canLoadMore:
      state.status === "ready" &&
      Boolean(state.hasMore) &&
      Boolean(provider.loadMore) &&
      !provider.loadingMore,
    loadingMore: Boolean(provider.loadingMore),
    canRetry: state.status === "error" && Boolean(provider.retry),
  }
}
