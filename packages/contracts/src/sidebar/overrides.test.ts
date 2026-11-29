import { describe, expect, it } from "vitest"
import { SIDEBAR_TREE } from "./constants.js"
import {
  applySidebarOverrides,
  isKnownSidebarKey,
  type SidebarOverride,
} from "./overrides.js"
import type { SidebarDto } from "./schemas.js"

const heading = SIDEBAR_TREE.find((h) => h.options.length >= 2)!
const [a, b] = heading.options

const base: SidebarDto = [
  {
    id: "h1",
    name: heading.name,
    label: "Heading",
    icon: "x",
    options: [a!, b!].map((o) => ({
      id: o.name,
      name: o.name,
      label: o.name,
      icon: "i",
      path: "/p",
    })),
  },
]

const ov = (
  p: Partial<SidebarOverride> & Pick<SidebarOverride, "kind" | "name">
): SidebarOverride => ({
  labelEn: null,
  labelAr: null,
  icon: null,
  sortOrder: null,
  hidden: null,
  ...p,
})

describe("applySidebarOverrides", () => {
  it("returns the registry sidebar when there are no overrides", () => {
    expect(applySidebarOverrides(base, [])).toBe(base)
  })

  it("override label wins per locale and falls back to the registry", () => {
    const o = ov({ kind: "option", name: a!.name, labelEn: "Custom" })
    expect(
      applySidebarOverrides(base, [o], "en")[0]!.options.find(
        (x) => x.name === a!.name
      )!.label
    ).toBe("Custom")
    expect(
      applySidebarOverrides(base, [o], "ar")[0]!.options.find(
        (x) => x.name === a!.name
      )!.label
    ).toBe(a!.name)
  })

  it("reorders by sortOrder", () => {
    const o = ov({ kind: "option", name: b!.name, sortOrder: 1 })
    expect(applySidebarOverrides(base, [o])[0]!.options[0]!.name).toBe(b!.name)
  })

  it("hidden removes the link, and the heading when it empties", () => {
    const one = applySidebarOverrides(base, [
      ov({ kind: "option", name: a!.name, hidden: true }),
    ])
    expect(one[0]!.options.map((x) => x.name)).toEqual([b!.name])
    const none = applySidebarOverrides(base, [
      ov({ kind: "option", name: a!.name, hidden: true }),
      ov({ kind: "option", name: b!.name, hidden: true }),
    ])
    expect(none).toEqual([])
  })

  it("never adds an item the gate removed (PA-R15)", () => {
    const gated: SidebarDto = [{ ...base[0]!, options: [base[0]!.options[0]!] }]
    const out = applySidebarOverrides(gated, [
      ov({ kind: "option", name: b!.name, hidden: false, sortOrder: 0 }),
    ])
    expect(out[0]!.options.map((x) => x.name)).toEqual([a!.name])
  })

  it("ignores overrides for keys the registry no longer has", () => {
    expect(isKnownSidebarKey("option", "nope")).toBe(false)
    expect(
      applySidebarOverrides(base, [
        ov({ kind: "option", name: "nope", hidden: true }),
      ])
    ).toEqual(base)
  })
})
