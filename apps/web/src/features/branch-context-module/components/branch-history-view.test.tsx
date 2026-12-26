import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in Settings.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchHistoryViewState } from "../lib"
import type { BranchHistoryProvider } from "../types"
import {
  BranchHistoryView,
  type BranchHistoryCopy,
} from "./branch-history-view"

function copyFrom(messages: typeof enJson): BranchHistoryCopy {
  const h = messages.history
  return {
    title: h.title,
    description: h.description,
    loading: h.loading,
    error: h.error,
    retry: h.retry,
    permissionDenied: h.permissionDenied,
    empty: h.empty,
    kinds: {
      created: h.kinds.created,
      updated: h.kinds.updated,
      deactivated: h.kinds.deactivated,
      reactivated: h.kinds.reactivated,
      "set-default": h.kinds.setDefault,
      "warehouse-assigned": h.kinds.warehouseAssigned,
      "warehouse-unassigned": h.kinds.warehouseUnassigned,
      "member-assigned": h.kinds.memberAssigned,
      "member-unassigned": h.kinds.memberUnassigned,
    },
    actorLabel: h.actor,
    systemActor: h.systemActor,
    timeLabel: h.time,
    timeUnknown: h.timeUnknown,
    previousValueLabel: h.previousValue,
    newValueLabel: h.newValue,
    previousValueMissing: h.previousValueMissing,
    loadMore: h.loadMore,
    loadingMore: h.loadingMore,
    formatTime: (occurredAt) => `at ${occurredAt}`,
  }
}

function render(
  messages: typeof enJson,
  provider: BranchHistoryProvider,
  dir: "ltr" | "rtl" = "ltr"
) {
  return renderToString(
    <div dir={dir}>
      <BranchHistoryView
        copy={copyFrom(messages)}
        state={branchHistoryViewState(provider)}
        onLoadMore={provider.loadMore}
        onRetry={provider.retry}
      />
    </div>
  )
}

const base: BranchHistoryProvider = {
  branch: { id: "b1", label: "Main", code: "MAIN" },
  state: {
    status: "ready",
    entries: [
      {
        id: "e2",
        kind: "updated",
        actorLabel: "Sara",
        occurredAt: "2026-12-22T09:00:00Z",
        changes: [
          { fieldLabel: "Name", previousValue: "Main", newValue: "Central" },
        ],
      },
      {
        id: "e1",
        kind: "created",
        occurredAt: "2026-12-20T09:00:00Z",
      },
    ],
  },
}

describe("BranchHistoryView (#665 slice 6)", () => {
  it("shows actor, time and previous value for a material change", () => {
    const html = render(enJson, base)
    expect(html).toContain(enJson.history.kinds.updated)
    expect(html).toContain("Sara")
    expect(html).toContain('dateTime="2026-12-22T09:00:00Z"')
    expect(html).toContain(enJson.history.previousValue)
    expect(html).toContain("Main")
    expect(html).toContain("Central")
  })

  it("names a system actor and a missing previous value plainly", () => {
    const html = render(enJson, base)
    expect(html).toContain(enJson.history.systemActor)
    expect(html).toContain(enJson.history.previousValueMissing)
  })

  it("keeps loading, error, permission-denied and empty distinct", () => {
    expect(render(enJson, { ...base, state: { status: "loading" } })).toContain(
      enJson.history.loading
    )
    const error = render(enJson, {
      ...base,
      state: { status: "error" },
      retry: () => {},
    })
    expect(error).toContain('role="alert"')
    expect(error).toContain(enJson.history.retry)
    expect(
      render(enJson, { ...base, state: { status: "permission-denied" } })
    ).toContain(enJson.history.permissionDenied)
    expect(
      render(enJson, { ...base, state: { status: "ready", entries: [] } })
    ).toContain(enJson.history.empty)
  })

  it("offers older entries only when the provider has more", () => {
    const withMore = render(enJson, {
      ...base,
      state: {
        status: "ready",
        entries: base.state.status === "ready" ? base.state.entries : [],
        hasMore: true,
      },
      loadMore: () => {},
    })
    expect(withMore).toContain(enJson.history.loadMore)
    expect(render(enJson, base)).not.toContain(enJson.history.loadMore)
  })

  it("renders Arabic RTL from the real ar locale with no English leak", () => {
    const html = render(
      arJson as typeof enJson,
      { ...base, branch: { ...base.branch, label: "الرئيسي" } },
      "rtl"
    )
    expect(html).toContain(arJson.history.title)
    expect(html).toContain(arJson.history.kinds.updated)
    expect(html).toContain(arJson.history.previousValue)
    expect(html).not.toContain(enJson.history.title)
    expect(html).not.toContain(enJson.history.kinds.updated)
  })
})
