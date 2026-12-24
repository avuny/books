import { describe, expect, it } from "vitest"

import type { BranchSettingsBranch } from "../types"
import { branchSettingsViewState } from "./branch-settings-state"

const branch = (
  overrides: Partial<BranchSettingsBranch>
): BranchSettingsBranch => ({
  id: "b1",
  label: "Main",
  isDefault: false,
  isActive: true,
  warehouses: [],
  members: [],
  blockers: [],
  ...overrides,
})

describe("branchSettingsViewState (#665 slice 2)", () => {
  it("passes loading, error and permission-denied through untouched", () => {
    expect(branchSettingsViewState({ status: "loading" })).toEqual({
      kind: "loading",
    })
    expect(branchSettingsViewState({ status: "error" })).toEqual({
      kind: "error",
    })
    expect(branchSettingsViewState({ status: "permission-denied" })).toEqual({
      kind: "permission-denied",
    })
  })

  it("reports empty with the manage capability intact", () => {
    expect(
      branchSettingsViewState({
        status: "ready",
        branches: [],
        canManage: true,
      })
    ).toEqual({ kind: "empty", canManage: true })
  })

  it("leads with the default, then active, then inactive branches", () => {
    const state = branchSettingsViewState({
      status: "ready",
      canManage: true,
      branches: [
        branch({ id: "old", label: "Old", isActive: false }),
        branch({ id: "north", label: "North" }),
        branch({ id: "main", label: "Main", isDefault: true }),
      ],
    })
    expect(state.kind).toBe("ready")
    if (state.kind !== "ready") return
    expect(state.rows.map((row) => row.branch.id)).toEqual([
      "main",
      "north",
      "old",
    ])
  })

  it("never offers deactivation for the default or a blocked branch", () => {
    const state = branchSettingsViewState({
      status: "ready",
      canManage: true,
      branches: [
        branch({ id: "main", isDefault: true }),
        branch({ id: "north", blockers: ["Open documents"] }),
        branch({ id: "south" }),
      ],
    })
    if (state.kind !== "ready") throw new Error("expected ready")
    const byId = new Map(state.rows.map((row) => [row.branch.id, row]))
    expect(byId.get("main")?.canDeactivate).toBe(false)
    expect(byId.get("north")?.canDeactivate).toBe(false)
    expect(byId.get("south")?.canDeactivate).toBe(true)
    expect(byId.get("main")?.canSetDefault).toBe(false)
    expect(byId.get("north")?.canSetDefault).toBe(true)
  })

  it("offers no actions at all without the manage capability", () => {
    const state = branchSettingsViewState({
      status: "ready",
      canManage: false,
      branches: [branch({ id: "north" })],
    })
    if (state.kind !== "ready") throw new Error("expected ready")
    expect(state.rows[0].canDeactivate).toBe(false)
    expect(state.rows[0].canSetDefault).toBe(false)
  })
})
