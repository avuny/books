import { describe, expect, it } from "vitest"

import { branchColumnState, branchFilterViewState } from "./branch-filter-state"

const main = { id: "b-main", label: "Main", code: "MAIN", isDefault: true }
const north = { id: "b-north", label: "North" }

describe("branchFilterViewState (#665 slice 3)", () => {
  it("passes loading, error and permission-denied through untouched", () => {
    expect(branchFilterViewState({ status: "loading" })).toEqual({
      kind: "loading",
    })
    expect(branchFilterViewState({ status: "error" })).toEqual({
      kind: "error",
    })
    expect(branchFilterViewState({ status: "permission-denied" })).toEqual({
      kind: "permission-denied",
    })
  })

  it("reports empty when no branch is authorized", () => {
    expect(
      branchFilterViewState({
        status: "ready",
        branches: [],
        selection: { kind: "all" },
        canViewAll: true,
      })
    ).toEqual({ kind: "empty" })
  })

  it("names a single authorized branch with no filter control", () => {
    expect(
      branchFilterViewState({
        status: "ready",
        branches: [main],
        selection: { kind: "all" },
        canViewAll: true,
      })
    ).toEqual({ kind: "single", branch: main })
  })

  it("offers all-branches first only where that view is allowed", () => {
    const withAll = branchFilterViewState({
      status: "ready",
      branches: [main, north],
      selection: { kind: "branch", branchId: "b-north" },
      canViewAll: true,
    })
    if (withAll.kind !== "ready") throw new Error("expected ready")
    expect(withAll.options.map((option) => option.kind)).toEqual([
      "all",
      "branch",
      "branch",
    ])
    expect(withAll.selection).toEqual({ kind: "branch", branchId: "b-north" })

    const withoutAll = branchFilterViewState({
      status: "ready",
      branches: [main, north],
      selection: { kind: "all" },
      canViewAll: false,
    })
    if (withoutAll.kind !== "ready") throw new Error("expected ready")
    expect(withoutAll.options.every((option) => option.kind === "branch")).toBe(
      true
    )
    // All-branches was not offered, so it is never displayed as current.
    expect(withoutAll.selection).toEqual({ kind: "branch", branchId: "b-main" })
  })

  it("never displays a stale selection the provider did not offer", () => {
    const state = branchFilterViewState({
      status: "ready",
      branches: [main, north],
      selection: { kind: "branch", branchId: "b-gone" },
      canViewAll: true,
    })
    if (state.kind !== "ready") throw new Error("expected ready")
    expect(state.selection).toEqual({ kind: "all" })
  })
})

describe("branchColumnState (#665 slice 3)", () => {
  it("shows the server-resolved branch, with its warehouse when derived", () => {
    expect(
      branchColumnState({ branch: main, warehouseLabel: "Main warehouse" })
    ).toEqual({
      kind: "branch",
      label: "Main",
      code: "MAIN",
      viaWarehouse: "Main warehouse",
    })
    expect(branchColumnState({ branch: north })).toEqual({
      kind: "branch",
      label: "North",
      code: undefined,
      viaWarehouse: undefined,
    })
  })

  it("invents no branch for a record that has none", () => {
    expect(branchColumnState({ branch: null })).toEqual({ kind: "unassigned" })
    expect(branchColumnState({})).toEqual({ kind: "unassigned" })
  })
})
