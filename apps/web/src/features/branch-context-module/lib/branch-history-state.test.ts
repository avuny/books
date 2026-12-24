import { describe, expect, it } from "vitest"

import type { BranchHistoryProvider } from "../types"
import { branchHistoryViewState } from "./branch-history-state"

const provider = (
  overrides: Partial<BranchHistoryProvider>
): BranchHistoryProvider => ({
  branch: { id: "b1", label: "Main", code: "MAIN" },
  state: { status: "ready", entries: [] },
  ...overrides,
})

describe("branchHistoryViewState (#665 slice 6)", () => {
  it("orders entries newest first without mutating the provider's list", () => {
    const entries = [
      {
        id: "e1",
        kind: "created" as const,
        actorLabel: "Sara",
        occurredAt: "2026-12-20T09:00:00Z",
      },
      {
        id: "e2",
        kind: "updated" as const,
        actorLabel: "Omar",
        occurredAt: "2026-12-22T09:00:00Z",
        changes: [
          { fieldLabel: "Name", previousValue: "Main", newValue: "Central" },
        ],
      },
    ]
    const state = branchHistoryViewState(
      provider({ state: { status: "ready", entries } })
    )
    expect(state.rows.map((row) => row.entry.id)).toEqual(["e2", "e1"])
    expect(entries.map((entry) => entry.id)).toEqual(["e1", "e2"])
    expect(state.isEmpty).toBe(false)
  })

  it("flags a missing previous value instead of implying it is known", () => {
    const state = branchHistoryViewState(
      provider({
        state: {
          status: "ready",
          entries: [
            {
              id: "e1",
              kind: "updated",
              occurredAt: "2026-12-22T09:00:00Z",
              changes: [{ fieldLabel: "Code", newValue: "MAIN" }],
            },
            {
              id: "e2",
              kind: "deactivated",
              occurredAt: "2026-12-21T09:00:00Z",
            },
            {
              id: "e3",
              kind: "updated",
              occurredAt: "2026-12-20T09:00:00Z",
              changes: [
                {
                  fieldLabel: "Name",
                  previousValue: "Main",
                  newValue: "Central",
                },
              ],
            },
          ],
        },
      })
    )
    expect(state.rows.map((row) => row.previousValueMissing)).toEqual([
      true,
      true,
      false,
    ])
  })

  it("sorts an unparseable time last and flags it, never re-dating it", () => {
    const state = branchHistoryViewState(
      provider({
        state: {
          status: "ready",
          entries: [
            { id: "bad", kind: "created", occurredAt: "not-a-date" },
            {
              id: "good",
              kind: "updated",
              occurredAt: "2026-12-22T09:00:00Z",
            },
          ],
        },
      })
    )
    expect(state.rows.map((row) => row.entry.id)).toEqual(["good", "bad"])
    expect(state.rows[1].timeUnknown).toBe(true)
    expect(state.rows[0].timeUnknown).toBe(false)
  })

  it("offers load-more only with more entries and a callback", () => {
    const ready = { status: "ready" as const, entries: [], hasMore: true }
    expect(
      branchHistoryViewState(provider({ state: ready, loadMore: () => {} }))
        .canLoadMore
    ).toBe(true)
    expect(branchHistoryViewState(provider({ state: ready })).canLoadMore).toBe(
      false
    )
    expect(
      branchHistoryViewState(
        provider({ state: ready, loadMore: () => {}, loadingMore: true })
      ).canLoadMore
    ).toBe(false)
  })

  it("keeps loading, error, permission-denied and empty distinct", () => {
    expect(
      branchHistoryViewState(provider({ state: { status: "loading" } })).isEmpty
    ).toBe(false)
    expect(
      branchHistoryViewState(
        provider({ state: { status: "error" }, retry: () => {} })
      ).canRetry
    ).toBe(true)
    expect(
      branchHistoryViewState(provider({ state: { status: "error" } })).canRetry
    ).toBe(false)
    expect(
      branchHistoryViewState(
        provider({ state: { status: "permission-denied" } })
      ).rows
    ).toEqual([])
    expect(branchHistoryViewState(provider({})).isEmpty).toBe(true)
  })
})
