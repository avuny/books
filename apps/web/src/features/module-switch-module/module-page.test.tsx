import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

import type { ModuleView } from "./module-api"

const state = vi.hoisted(() => ({
  modules: [] as unknown[],
  canUpdate: true,
  resolved: true,
  planEnded: null as "trial" | "plan" | null,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

// The page asks whether a module is presentable; the catalog itself is not what this test is about.
vi.mock("@avuny/contracts/modules", () => ({
  isModulePresentable: () => true,
}))

// The switch is a base-ui control; what this test is about is what the page hands it, so the mock
// exposes exactly that: whether it is disabled, and the label it carries.
vi.mock("@workspace/ui/components/switch", () => ({
  Switch: ({
    checked,
    disabled,
    "aria-label": ariaLabel,
    "aria-describedby": describedBy,
  }: {
    checked?: boolean
    disabled?: boolean
    "aria-label"?: string
    "aria-describedby"?: string
    onCheckedChange?: (on: boolean) => void
  }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked ? "true" : "false"}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      data-disabled={disabled ? "true" : "false"}
    />
  ),
}))

vi.mock("./module-api", () => ({
  useModuleData: () => ({
    isLoading: false,
    isError: false,
    modules: state.modules,
    planEnded: state.planEnded,
  }),
  useModuleActions: () => ({ pending: false, setEnabled: async () => null }),
  useModuleAbilities: () => ({
    canUpdate: state.canUpdate,
    resolved: state.resolved,
  }),
}))

import { ModulesPage } from "./module-page"

const moduleRow = (): ModuleView => ({
  key: "sales",
  state: "enabled",
  entitled: true,
  switchedOn: true,
  switchable: true,
  dependsOn: ["inventory"],
})

function render(): string {
  return renderToString((<ModulesPage orgId="org-1" />) as ReactNode)
}

describe("ModulesPage switch and the caller's rights (#1630)", () => {
  it("disables the switch and says why for a caller without update:organization", () => {
    state.modules = [moduleRow()]
    state.canUpdate = false
    state.resolved = true
    const html = render()
    expect(html).toContain('data-disabled="true"')
    expect(html).toContain("modules.readOnlyHint")
    expect(html).toContain('aria-describedby="sales-read-only"')
  })

  it("leaves the switch live and shows no read-only line for a caller who holds the write", () => {
    state.modules = [moduleRow()]
    state.canUpdate = true
    state.resolved = true
    const html = render()
    expect(html).toContain('data-disabled="false"')
    expect(html).not.toContain("modules.readOnlyHint")
  })

  it("does not claim the setting is not theirs before the snapshot has loaded", () => {
    // Rights are unknown while the permission query is in flight: the control stays disabled so no
    // click is sent, but the screen does not yet tell the caller their role is the reason.
    state.modules = [moduleRow()]
    state.canUpdate = false
    state.resolved = false
    const html = render()
    expect(html).toContain('data-disabled="true"')
    expect(html).not.toContain("modules.readOnlyHint")
  })
})

describe("ModulesPage locked copy for an ended subscription (#1995)", () => {
  const lockedRow = (): ModuleView => ({
    ...moduleRow(),
    state: "locked",
    entitled: false,
    switchedOn: false,
  })

  it("names the lapsed trial instead of the free plan", () => {
    state.modules = [lockedRow()]
    state.planEnded = "trial"
    const html = render()
    expect(html).toContain("modules.trialEndedHint")
    expect(html).toContain("modules.introTrialEnded")
    expect(html).not.toContain("modules.lockedHint")
  })

  it("names the ended paid plan instead of the free plan", () => {
    state.modules = [lockedRow()]
    state.planEnded = "plan"
    const html = render()
    expect(html).toContain("modules.planEndedHint")
    expect(html).not.toContain("modules.lockedHint")
  })

  it("keeps the free-plan wording while a subscription is live", () => {
    state.modules = [lockedRow()]
    state.planEnded = null
    const html = render()
    expect(html).toContain("modules.lockedHint")
    expect(html).toContain("modules.intro")
  })
})
