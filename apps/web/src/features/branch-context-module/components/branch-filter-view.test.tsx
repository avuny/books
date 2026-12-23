import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

// The real locale files, so a key renamed on one side fails here rather
// than rendering a raw key in a module list.
import arJson from "../../../../../../packages/contracts/src/operational-branch/locales/ar.json"
import enJson from "../../../../../../packages/contracts/src/operational-branch/locales/en.json"
import { branchColumnState, branchFilterViewState } from "../lib"
import type { BranchFilterLoadState } from "../types"
import {
  BranchColumnBadge,
  BranchFilterView,
  type BranchFilterCopy,
} from "./branch-filter-view"

function copyFrom(messages: typeof enJson): BranchFilterCopy {
  const f = messages.filter
  return {
    label: f.label,
    all: f.all,
    loading: f.loading,
    error: f.error,
    retry: f.retry,
    permissionDenied: f.permissionDenied,
    empty: f.empty,
    singleAria: (branch) => f.singleAria.replace("{branch}", branch),
    optionAria: (branch) => f.optionAria.replace("{branch}", branch),
  }
}

function render(
  messages: typeof enJson,
  load: BranchFilterLoadState,
  dir: "ltr" | "rtl" = "ltr"
) {
  return renderToString(
    <div dir={dir}>
      <BranchFilterView
        copy={copyFrom(messages)}
        state={branchFilterViewState(load)}
        onSelect={() => {}}
        onRetry={() => {}}
      />
    </div>
  )
}

const ready: BranchFilterLoadState = {
  status: "ready",
  branches: [
    { id: "b-main", label: "Main", code: "MAIN", isDefault: true },
    { id: "b-north", label: "North" },
  ],
  selection: { kind: "branch", branchId: "b-north" },
  canViewAll: true,
}

describe("BranchFilterView (#665 slice 3)", () => {
  it("offers all-branches and each branch, current one pressed", () => {
    const html = render(enJson, ready)
    expect(html).toContain('data-testid="branch-filter"')
    expect(html).toContain('data-state="ready"')
    expect(html).toContain(enJson.filter.all)
    expect(html).toContain("Main")
    expect(html).toContain("North")
    expect(html).toContain(
      `aria-label="${enJson.filter.optionAria.replace("{branch}", "North")}"`
    )
    expect(html).toContain('aria-pressed="true"')
  })

  it("renders loading, error, permission-denied, empty and single states", () => {
    expect(render(enJson, { status: "loading" })).toContain(
      enJson.filter.loading
    )
    const error = render(enJson, { status: "error" })
    expect(error).toContain(enJson.filter.error)
    expect(error).toContain(enJson.filter.retry)
    expect(render(enJson, { status: "permission-denied" })).toContain(
      enJson.filter.permissionDenied
    )
    expect(
      render(enJson, {
        status: "ready",
        branches: [],
        selection: { kind: "all" },
        canViewAll: true,
      })
    ).toContain(enJson.filter.empty)
    const single = render(enJson, {
      status: "ready",
      branches: [{ id: "b-main", label: "Main" }],
      selection: { kind: "all" },
      canViewAll: true,
    })
    expect(single).toContain('data-state="single"')
    expect(single).toContain("Main")
    expect(single).not.toContain('aria-pressed="true"')
  })

  it("renders the branch column badge and the unassigned state", () => {
    const badge = renderToString(
      <BranchColumnBadge
        state={branchColumnState({
          branch: { id: "b-main", label: "Main", code: "MAIN" },
          warehouseLabel: "Main warehouse",
        })}
        copy={{
          unassigned: enJson.filter.unassigned,
          viaWarehouse: (warehouse) =>
            enJson.filter.viaWarehouse.replace("{warehouse}", warehouse),
        }}
      />
    )
    expect(badge).toContain("Main")
    expect(badge).toContain(
      enJson.filter.viaWarehouse.replace("{warehouse}", "Main warehouse")
    )
    const unassigned = renderToString(
      <BranchColumnBadge
        state={branchColumnState({ branch: null })}
        copy={{
          unassigned: enJson.filter.unassigned,
          viaWarehouse: (warehouse) => warehouse,
        }}
      />
    )
    expect(unassigned).toContain(enJson.filter.unassigned)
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
        selection: { kind: "all" },
        canViewAll: true,
      },
      "rtl"
    )
    expect(html).toContain('dir="rtl"')
    expect(html).toContain(arJson.filter.all)
    expect(html).toContain("الرئيسي")
    // No English fallback leaks into the Arabic rendering.
    expect(html).not.toContain(enJson.filter.all)
    expect(html).not.toContain(enJson.filter.label)
  })

  it("keeps en/ar key parity for the filter copy", () => {
    const keys = (value: unknown, prefix = ""): string[] =>
      typeof value === "object" && value !== null
        ? Object.entries(value).flatMap(([key, child]) =>
            keys(child, prefix ? `${prefix}.${key}` : key)
          )
        : [prefix]
    expect(keys(arJson.filter).sort()).toEqual(keys(enJson.filter).sort())
  })
})
