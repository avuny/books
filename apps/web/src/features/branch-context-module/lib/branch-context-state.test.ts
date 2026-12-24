import { describe, expect, it } from "vitest"

import { branchContextSelectorState } from "./branch-context-state"

const main = { id: "b-main", label: "Main", code: "MAIN", isDefault: true }
const north = { id: "b-north", label: "North", code: "NTH" }
const south = { id: "b-south", label: "South", code: "STH" }

describe("branchContextSelectorState (#665 slice 1)", () => {
  it("passes loading and error through without inventing branches", () => {
    expect(branchContextSelectorState({ status: "loading" })).toEqual({
      kind: "loading",
    })
    expect(branchContextSelectorState({ status: "error" })).toEqual({
      kind: "error",
    })
  })

  it("offers nothing when the member is authorized for no branch", () => {
    expect(
      branchContextSelectorState({
        status: "ready",
        branches: [],
        selectedBranchId: null,
      })
    ).toEqual({ kind: "none" })
  })

  it("names the one authorized branch without a redundant selector", () => {
    expect(
      branchContextSelectorState({
        status: "ready",
        branches: [north],
        selectedBranchId: null,
      })
    ).toEqual({ kind: "single", branch: north })
  })

  it("selects the member's current context among several branches", () => {
    const state = branchContextSelectorState({
      status: "ready",
      branches: [main, north, south],
      selectedBranchId: "b-south",
    })
    expect(state.kind).toBe("multiple")
    if (state.kind !== "multiple") return
    expect(state.selected.id).toBe("b-south")
    expect(state.branches.filter((b) => b.active).map((b) => b.id)).toEqual([
      "b-south",
    ])
  })

  it("falls back to the default branch before any context is chosen", () => {
    const state = branchContextSelectorState({
      status: "ready",
      branches: [north, main],
      selectedBranchId: null,
    })
    expect(state.kind).toBe("multiple")
    if (state.kind !== "multiple") return
    expect(state.selected.id).toBe("b-main")
  })

  it("never displays a remembered selection that is no longer offered", () => {
    const state = branchContextSelectorState({
      status: "ready",
      branches: [north, south],
      selectedBranchId: "b-revoked",
    })
    expect(state.kind).toBe("multiple")
    if (state.kind !== "multiple") return
    expect(state.selected.id).toBe("b-north")
    expect(state.branches.some((b) => b.id === "b-revoked")).toBe(false)
  })
})
