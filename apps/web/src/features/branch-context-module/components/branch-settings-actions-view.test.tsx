import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in Settings.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchSettingsActionsViewState } from "../lib"
import type { BranchSettingsActionsProvider } from "../types"
import {
  BranchSettingsActionsView,
  type BranchSettingsActionsCopy,
} from "./branch-settings-actions-view"

function copyFrom(messages: typeof enJson): BranchSettingsActionsCopy {
  const a = messages.actions
  return {
    titles: {
      deactivate: a.deactivate.title,
      reactivate: a.reactivate.title,
      "set-default": a.setDefault.title,
    },
    descriptions: {
      deactivate: a.deactivate.description,
      reactivate: a.reactivate.description,
      "set-default": a.setDefault.description,
    },
    confirmLabels: {
      deactivate: a.deactivate.confirm,
      reactivate: a.reactivate.confirm,
      "set-default": a.setDefault.confirm,
    },
    confirming: a.confirming,
    cancel: a.cancel,
    defaultLabel: messages.settings.labels.default,
    inactiveLabel: messages.settings.labels.inactive,
    blockersLabel: messages.settings.labels.blockers,
    registeredChecksLabel: a.registeredChecks,
    noRegisteredChecks: a.noRegisteredChecks,
    warehousesLabel: messages.settings.labels.warehouses,
    membersLabel: messages.settings.labels.members,
    noneAssigned: messages.settings.labels.noneAssigned,
    assignedLabel: a.assigned,
    notAssignedLabel: a.notAssigned,
    refusals: {
      permission: a.refusals.permission,
      "read-only": a.refusals.readOnly,
      "already-default": a.refusals.alreadyDefault,
      "default-branch": a.refusals.defaultBranch,
      inactive: a.refusals.inactive,
      "already-active": a.refusals.alreadyActive,
      blocked: a.refusals.blocked,
    },
    toggleWarehouseAria: (warehouse, branch) =>
      a.toggleWarehouseAria
        .replace("{warehouse}", warehouse)
        .replace("{branch}", branch),
    toggleMemberAria: (member, branch) =>
      a.toggleMemberAria
        .replace("{member}", member)
        .replace("{branch}", branch),
  }
}

function render(
  messages: typeof enJson,
  provider: BranchSettingsActionsProvider,
  dir: "ltr" | "rtl" = "ltr"
) {
  return renderToString(
    <div dir={dir}>
      <BranchSettingsActionsView
        copy={copyFrom(messages)}
        state={branchSettingsActionsViewState(provider)}
        onConfirm={provider.confirm}
        onCancel={provider.cancel}
        onToggleWarehouse={provider.toggleWarehouse}
        onToggleMember={provider.toggleMember}
      />
    </div>
  )
}

const base: BranchSettingsActionsProvider = {
  action: "deactivate",
  branch: {
    id: "b1",
    label: "Main",
    code: "MAIN",
    isDefault: false,
    isActive: true,
  },
  canManage: true,
  confirm: () => {},
  cancel: () => {},
  warehouses: [{ id: "w1", label: "North warehouse", assigned: true }],
  members: [{ id: "m1", label: "Sara", assigned: false }],
  toggleWarehouse: () => {},
  toggleMember: () => {},
}

describe("BranchSettingsActionsView (#665 slice 5)", () => {
  it("renders blockers with their check kind and disables confirmation", () => {
    const html = render(enJson, {
      ...base,
      blockers: [{ checkLabel: "Members", message: "2 members assigned" }],
      registeredCheckLabels: ["Members"],
    })
    expect(html).toContain("Cannot be deactivated yet")
    expect(html).toContain("Members")
    expect(html).toContain("2 members assigned")
    expect(html).toContain(enJson.actions.refusals.blocked)
    expect(html).toContain("disabled")
  })

  it("says no registered checks instead of implying safety", () => {
    const html = render(enJson, base)
    expect(html).toContain(enJson.actions.noRegisteredChecks)
    expect(html).not.toContain("safe")
  })

  it("renders assignment toggles with pressed state and accessible names", () => {
    const html = render(enJson, base)
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain("Assign warehouse North warehouse to Main")
    expect(html).toContain("Assign member Sara to Main")
  })

  it("renders Arabic RTL from the real ar locale with no English leak", () => {
    const html = render(
      arJson as typeof enJson,
      { ...base, branch: { ...base.branch, label: "الرئيسي" } },
      "rtl"
    )
    expect(html).toContain(arJson.actions.deactivate.title)
    expect(html).toContain(arJson.actions.noRegisteredChecks)
    expect(html).toContain(arJson.settings.labels.warehouses)
    expect(html).not.toContain(enJson.actions.deactivate.title)
    expect(html).not.toContain(enJson.actions.assigned)
  })

  it("shows the server refusal verbatim", () => {
    const html = render(enJson, { ...base, serverError: "Branch is in use" })
    expect(html).toContain('role="alert"')
    expect(html).toContain("Branch is in use")
  })
})
