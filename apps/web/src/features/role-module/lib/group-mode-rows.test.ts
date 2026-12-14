import { describe, expect, it } from "vitest"

import { groupRowsByApplication } from "./group-mode-rows"
import type { RoleModeRowOption } from "../forms/role-form-types"

const row = (
  id: string,
  applicationKey: string,
  applicationLabel: { en: string; ar: string } | null = null
): RoleModeRowOption => ({
  id,
  label: id,
  isDefault: false,
  applicationKey,
  applicationLabel,
  versionNumber: 1,
  order: 1,
  retired: false,
})

describe("groupRowsByApplication (#735 item 9)", () => {
  it("keeps one flat group for a single application, with no heading", () => {
    const groups = groupRowsByApplication(
      [row("a", "core", { en: "Core", ar: "الأساسية" }), row("b", "core")],
      "en"
    )
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBeNull()
    expect(groups[0].rows.map((r) => r.id)).toEqual(["a", "b"])
  })

  it("splits by application and names each group when an organization owns more than one", () => {
    const groups = groupRowsByApplication(
      [
        row("a", "core", { en: "Core", ar: "الأساسية" }),
        row("b", "inventory", { en: "Inventory", ar: "المخزون" }),
        row("c", "core"),
      ],
      "en"
    )
    expect(groups.map((g) => g.applicationKey)).toEqual(["core", "inventory"])
    expect(groups.map((g) => g.label)).toEqual(["Core", "Inventory"])
    expect(groups[0].rows.map((r) => r.id)).toEqual(["a", "c"])
  })

  it("uses the Arabic name for an Arabic interface", () => {
    const groups = groupRowsByApplication(
      [
        row("a", "core", { en: "Core", ar: "الأساسية" }),
        row("b", "inventory", { en: "Inventory", ar: "المخزون" }),
      ],
      "ar"
    )
    expect(groups.map((g) => g.label)).toEqual(["الأساسية", "المخزون"])
  })

  it("falls back to no heading for a group whose rows carry no name", () => {
    const groups = groupRowsByApplication(
      [row("a", "core"), row("b", "inventory")],
      "en"
    )
    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.label === null)).toBe(true)
  })

  it("handles an empty catalog without inventing a group", () => {
    expect(groupRowsByApplication([], "en")).toEqual([
      { applicationKey: "", label: null, rows: [] },
    ])
  })
})
