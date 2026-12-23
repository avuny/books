import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in the shell.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchContextSelectorState } from "../lib"
import type { BranchContextLoadState } from "../types"
import {
  BranchContextSelectorView,
  type BranchContextSelectorCopy,
} from "./branch-context-selector-view"
// The menu is closed in every render, so the source shape is what a unit
// test can check for the #1711 group rule, as the mode switcher does.
import componentSource from "./branch-context-selector-view.tsx?raw"

function copyFrom(
  messages: typeof enJson,
  selectedLabel: string
): BranchContextSelectorCopy {
  const fill = (value: string) => value.replace("{branch}", selectedLabel)
  return {
    label: messages.context.label,
    ariaLabel: fill(messages.context.aria),
    singleAriaLabel: fill(messages.context.singleAria),
    loading: messages.context.loading,
    error: messages.context.error,
    retry: messages.context.retry,
    none: messages.context.none,
    noneAriaLabel: messages.context.noneAria,
    defaultLabel: messages.context.default,
  }
}

function render(
  messages: typeof enJson,
  load: BranchContextLoadState,
  dir: "ltr" | "rtl" = "ltr"
) {
  const state = branchContextSelectorState(load)
  const selectedLabel =
    state.kind === "multiple"
      ? state.selected.label
      : state.kind === "single"
        ? state.branch.label
        : ""
  return renderToString(
    <div dir={dir}>
      <BranchContextSelectorView
        copy={copyFrom(messages, selectedLabel)}
        state={state}
        onSelectBranch={() => {}}
        onRetry={() => {}}
      />
    </div>
  )
}

const main = { id: "b-main", label: "Main", code: "MAIN", isDefault: true }
const north = { id: "b-north", label: "North", code: "NTH" }

describe("BranchContextSelectorView (#665 slice 1)", () => {
  it("names the selected branch on the trigger when several are offered", () => {
    const html = render(enJson, {
      status: "ready",
      branches: [main, north],
      selectedBranchId: "b-north",
    })
    expect(html).toContain('data-testid="branch-context-selector"')
    expect(html).toContain('data-state="multiple"')
    expect(html).toContain("Branch")
    expect(html).toContain("North")
    expect(html).toContain('aria-label="Branch: North. Switch branch"')
  })

  it("names the one authorized branch with no selector to open", () => {
    const html = render(enJson, {
      status: "ready",
      branches: [main],
      selectedBranchId: null,
    })
    expect(html).toContain('data-state="single"')
    expect(html).toContain('aria-label="Branch: Main"')
    expect(html).not.toContain("Switch branch")
    expect(html).not.toContain("<button")
  })

  it("renders loading, error with retry, and no-branch states", () => {
    expect(render(enJson, { status: "loading" })).toContain(
      enJson.context.loading
    )
    const error = render(enJson, { status: "error" })
    expect(error).toContain(enJson.context.error)
    expect(error).toContain(enJson.context.retry)
    const none = render(enJson, {
      status: "ready",
      branches: [],
      selectedBranchId: null,
    })
    expect(none).toContain('data-state="none"')
    expect(none).toContain(enJson.context.none)
  })

  it("renders Arabic copy in RTL from the real ar locale file", () => {
    const html = render(
      arJson,
      {
        status: "ready",
        branches: [
          { id: "b-main", label: "الرئيسي", isDefault: true },
          { id: "b-north", label: "الشمالي" },
        ],
        selectedBranchId: "b-north",
      },
      "rtl"
    )
    expect(html).toContain('dir="rtl"')
    expect(html).toContain(arJson.context.label)
    expect(html).toContain("الشمالي")
    expect(html).toContain(
      `aria-label="${arJson.context.aria.replace("{branch}", "الشمالي")}"`
    )
    // No English fallback leaks into the Arabic rendering.
    expect(html).not.toContain("Switch branch")
  })

  it("keeps en/ar key parity for the context copy", () => {
    expect(Object.keys(arJson.context).sort()).toEqual(
      Object.keys(enJson.context).sort()
    )
  })
})

// #1711: Base UI throws when a Menu.Label renders outside a Menu.Group.
describe("BranchContextSelectorView menu structure (#1711)", () => {
  it("renders the menu label inside a group", () => {
    const label = componentSource.indexOf("<DropdownMenuLabel")
    const group = componentSource.lastIndexOf("<DropdownMenuGroup", label)
    const groupEnd = componentSource.indexOf("</DropdownMenuGroup>", group)
    expect(label).toBeGreaterThan(-1)
    expect(group).toBeGreaterThan(-1)
    expect(label).toBeGreaterThan(group)
    expect(groupEnd).toBeGreaterThan(label)
  })
})
