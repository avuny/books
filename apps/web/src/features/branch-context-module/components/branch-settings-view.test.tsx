import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in Settings.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchSettingsViewState } from "../lib"
import type { BranchSettingsLoadState } from "../types"
import {
  BranchSettingsView,
  type BranchSettingsCopy,
} from "./branch-settings-view"

function copyFrom(messages: typeof enJson): BranchSettingsCopy {
  const s = messages.settings
  const fill = (value: string) => (branch: string) =>
    value.replace("{branch}", branch)
  return {
    title: s.title,
    description: s.description,
    loading: s.loading,
    error: s.error,
    retry: s.retry,
    permissionDenied: s.permissionDenied,
    emptyTitle: s.empty.title,
    emptyDescription: s.empty.description,
    create: s.actions.create,
    edit: s.actions.edit,
    deactivate: s.actions.deactivate,
    setDefault: s.actions.setDefault,
    defaultLabel: s.labels.default,
    inactiveLabel: s.labels.inactive,
    warehousesLabel: s.labels.warehouses,
    membersLabel: s.labels.members,
    noneAssigned: s.labels.noneAssigned,
    blockersLabel: s.labels.blockers,
    editAria: fill(s.actions.editAria),
    deactivateAria: fill(s.actions.deactivateAria),
    setDefaultAria: fill(s.actions.setDefaultAria),
  }
}

function render(
  messages: typeof enJson,
  load: BranchSettingsLoadState,
  dir: "ltr" | "rtl" = "ltr"
) {
  return renderToString(
    <div dir={dir}>
      <BranchSettingsView
        copy={copyFrom(messages)}
        state={branchSettingsViewState(load)}
        onCreate={() => {}}
        onEdit={() => {}}
        onDeactivate={() => {}}
        onSetDefault={() => {}}
        onRetry={() => {}}
      />
    </div>
  )
}

const ready: BranchSettingsLoadState = {
  status: "ready",
  canManage: true,
  branches: [
    {
      id: "b-main",
      label: "Main",
      code: "MAIN",
      isDefault: true,
      isActive: true,
      warehouses: ["Main warehouse"],
      members: ["Owner"],
      blockers: [],
    },
    {
      id: "b-north",
      label: "North",
      isDefault: false,
      isActive: true,
      warehouses: [],
      members: [],
      blockers: ["Open documents"],
    },
  ],
}

describe("BranchSettingsView (#665 slice 2)", () => {
  it("lists branches with default marker, assignments and blockers", () => {
    const html = render(enJson, ready)
    expect(html).toContain('data-testid="branch-settings"')
    expect(html).toContain('data-state="ready"')
    expect(html).toContain(enJson.settings.title)
    expect(html).toContain("Main warehouse")
    expect(html).toContain(enJson.settings.labels.default)
    expect(html).toContain(enJson.settings.labels.noneAssigned)
    expect(html).toContain("Open documents")
    expect(html).toContain(
      `aria-label="${enJson.settings.actions.editAria.replace("{branch}", "North")}"`
    )
    // The blocked branch's deactivate action is present but disabled, and
    // the default branch cannot be made default again.
    expect(html).toContain("disabled")
    expect(html).not.toContain(
      enJson.settings.actions.setDefaultAria.replace("{branch}", "Main")
    )
  })

  it("renders loading, error, permission-denied and empty states", () => {
    expect(render(enJson, { status: "loading" })).toContain(
      enJson.settings.loading
    )
    const error = render(enJson, { status: "error" })
    expect(error).toContain(enJson.settings.error)
    expect(error).toContain(enJson.settings.retry)
    expect(render(enJson, { status: "permission-denied" })).toContain(
      enJson.settings.permissionDenied
    )
    const empty = render(enJson, {
      status: "ready",
      branches: [],
      canManage: true,
    })
    expect(empty).toContain(enJson.settings.empty.title)
    expect(empty).toContain(enJson.settings.actions.create)
  })

  it("hides management actions without the manage capability", () => {
    const html = render(enJson, { ...ready, canManage: false })
    expect(html).not.toContain(enJson.settings.actions.create)
    expect(html).not.toContain(enJson.settings.actions.deactivate)
  })

  it("renders Arabic copy in RTL from the real ar locale file", () => {
    const html = render(
      arJson,
      {
        status: "ready",
        canManage: true,
        branches: [
          {
            id: "b-main",
            label: "الرئيسي",
            isDefault: true,
            isActive: true,
            warehouses: ["المخزن الرئيسي"],
            members: [],
            blockers: [],
          },
        ],
      },
      "rtl"
    )
    expect(html).toContain('dir="rtl"')
    expect(html).toContain(arJson.settings.title)
    expect(html).toContain("الرئيسي")
    expect(html).toContain(arJson.settings.labels.warehouses)
    // No English fallback leaks into the Arabic rendering.
    expect(html).not.toContain(enJson.settings.title)
    expect(html).not.toContain("Deactivate")
  })

  it("keeps en/ar key parity for the settings copy", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([key, child]) =>
            keys(child, prefix ? `${prefix}.${key}` : key)
          )
        : [prefix]
    expect(keys(arJson.settings).sort()).toEqual(
      keys(enJson.settings).sort()
    )
  })
})
