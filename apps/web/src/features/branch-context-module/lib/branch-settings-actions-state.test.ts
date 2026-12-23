import { describe, expect, it } from "vitest"

import type { BranchSettingsActionsProvider } from "../types"
import { branchSettingsActionsViewState } from "./branch-settings-actions-state"

const provider = (
  overrides: Partial<BranchSettingsActionsProvider>
): BranchSettingsActionsProvider => ({
  action: "deactivate",
  branch: { id: "b1", label: "Main", isDefault: false, isActive: true },
  canManage: true,
  confirm: () => {},
  ...overrides,
})

describe("branchSettingsActionsViewState (#665 slice 5)", () => {
  it("allows deactivating an active, non-default, unblocked branch", () => {
    const state = branchSettingsActionsViewState(
      provider({ registeredCheckLabels: ["Default branch"] })
    )
    expect(state.canConfirm).toBe(true)
    expect(state.refusal).toBeNull()
    expect(state.noRegisteredChecks).toBe(false)
  })

  it("flags empty blockers with no registered checks, never as safe", () => {
    const state = branchSettingsActionsViewState(provider({}))
    expect(state.noRegisteredChecks).toBe(true)
  })

  it("refuses deactivating the default, an inactive, or a blocked branch", () => {
    expect(
      branchSettingsActionsViewState(
        provider({
          branch: { id: "b1", label: "Main", isDefault: true, isActive: true },
        })
      ).refusal
    ).toBe("default-branch")
    expect(
      branchSettingsActionsViewState(
        provider({
          branch: {
            id: "b1",
            label: "Main",
            isDefault: false,
            isActive: false,
          },
        })
      ).refusal
    ).toBe("inactive")
    const blocked = branchSettingsActionsViewState(
      provider({
        blockers: [{ checkLabel: "Members", message: "2 members assigned" }],
      })
    )
    expect(blocked.refusal).toBe("blocked")
    expect(blocked.canConfirm).toBe(false)
  })

  it("refuses reactivate when active and set-default when already default or inactive", () => {
    expect(
      branchSettingsActionsViewState(provider({ action: "reactivate" })).refusal
    ).toBe("already-active")
    expect(
      branchSettingsActionsViewState(
        provider({
          action: "reactivate",
          branch: {
            id: "b1",
            label: "Main",
            isDefault: false,
            isActive: false,
          },
        })
      ).canConfirm
    ).toBe(true)
    expect(
      branchSettingsActionsViewState(
        provider({
          action: "set-default",
          branch: { id: "b1", label: "Main", isDefault: true, isActive: true },
        })
      ).refusal
    ).toBe("already-default")
  })

  it("permission and read-only refuse before any branch rule", () => {
    expect(
      branchSettingsActionsViewState(provider({ canManage: false })).refusal
    ).toBe("permission")
    expect(
      branchSettingsActionsViewState(provider({ confirm: undefined })).refusal
    ).toBe("read-only")
  })

  it("assignment toggles need manage, a callback, and no disabled reason", () => {
    const state = branchSettingsActionsViewState(
      provider({
        warehouses: [
          { id: "w1", label: "North", assigned: true },
          {
            id: "w2",
            label: "System",
            assigned: false,
            disabledReason: "Virtual warehouses cannot be assigned",
          },
        ],
        members: [{ id: "m1", label: "Sara", assigned: false }],
        toggleWarehouse: () => {},
      })
    )
    expect(state.warehouses.map((row) => row.canToggle)).toEqual([true, false])
    // No member callback: the surface is read-only for members.
    expect(state.members[0].canToggle).toBe(false)
  })

  it("submitting disables confirmation and toggles", () => {
    const state = branchSettingsActionsViewState(
      provider({
        submitting: true,
        warehouses: [{ id: "w1", label: "North", assigned: true }],
        toggleWarehouse: () => {},
      })
    )
    expect(state.canConfirm).toBe(false)
    expect(state.warehouses[0].canToggle).toBe(false)
  })
})
