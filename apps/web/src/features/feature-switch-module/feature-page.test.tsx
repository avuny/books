import { describe, expect, it, vi } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactNode } from "react"

import type { FeatureView } from "./feature-api"

const state = vi.hoisted(() => ({
  features: [] as unknown[],
  canUpdate: true,
  resolved: true,
}))

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => "ltr", language: "en" },
  }),
}))

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}))

// The switch is a base-ui control; what this test is about is what the page hands it.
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

vi.mock("./feature-api", () => ({
  useFeatureData: () => ({
    isLoading: false,
    isError: false,
    features: state.features,
  }),
  useFeatureActions: () => ({ pending: false, setEnabled: async () => null }),
  useFeatureAbilities: () => ({
    canUpdate: state.canUpdate,
    resolved: state.resolved,
  }),
}))

import { FeaturesPage } from "./feature-page"

const featureRow = (): FeatureView => ({
  key: "feature.multi_warehouse",
  state: "off",
})

function render(): string {
  return renderToString((<FeaturesPage orgId="org-1" />) as ReactNode)
}

describe("FeaturesPage switch and the caller's rights (#1630)", () => {
  it("disables the switch and says why for a caller without update:organization", () => {
    state.features = [featureRow()]
    state.canUpdate = false
    state.resolved = true
    const html = render()
    expect(html).toContain('data-disabled="true"')
    expect(html).toContain("features.readOnlyHint")
    expect(html).toContain(
      'aria-describedby="feature.multi_warehouse-read-only"'
    )
  })

  it("leaves the switch live and shows no read-only line for a caller who holds the write", () => {
    state.features = [featureRow()]
    state.canUpdate = true
    state.resolved = true
    const html = render()
    expect(html).toContain('data-disabled="false"')
    expect(html).not.toContain("features.readOnlyHint")
  })

  it("does not claim the setting is not theirs before the snapshot has loaded", () => {
    state.features = [featureRow()]
    state.canUpdate = false
    state.resolved = false
    const html = render()
    expect(html).toContain('data-disabled="true"')
    expect(html).not.toContain("features.readOnlyHint")
  })
})
