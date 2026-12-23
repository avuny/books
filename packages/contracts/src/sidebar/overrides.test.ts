import { describe, expect, it } from "vitest"
import { SIDEBAR_TREE } from "./constants.js"
import {
  applySidebarOverrides,
  isKnownSidebarKey,
  isValidGroupMove,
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

  it("map Arabic wins over legacy; absent key inherits the registry label, not English (#2073)", () => {
    const mapped = ov({
      kind: "option",
      name: a!.name,
      labelEn: "Custom",
      labelAr: "قديم",
      labelTranslations: { ar: "مخصص" },
    })
    expect(
      applySidebarOverrides(base, [mapped], "ar")[0]!.options.find(
        (x) => x.name === a!.name
      )!.label
    ).toBe("مخصص")

    const inherited = ov({
      kind: "option",
      name: a!.name,
      labelEn: "Custom",
      labelTranslations: {},
    })
    // Registry label in this fixture is the option name; never the English override.
    expect(
      applySidebarOverrides(base, [inherited], "ar")[0]!.options.find(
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

describe("group move (A3-02)", () => {
  const tree = SIDEBAR_TREE
  const from = tree[0]!
  const to = tree[1]!
  const opt = from.options[0]!

  it("accepts an option moved to a registry heading only", () => {
    expect(isValidGroupMove({ kind: "option", groupName: to.name })).toBe(true)
    expect(isValidGroupMove({ kind: "option", groupName: "nope" })).toBe(false)
    expect(isValidGroupMove({ kind: "heading", groupName: to.name })).toBe(
      false
    )
    expect(isValidGroupMove({ kind: "option", groupName: null })).toBe(true)
  })

  it("moves the option when the target heading is in the sidebar, else leaves it", () => {
    const o = {
      kind: "option" as const,
      name: opt.name,
      labelEn: null,
      labelAr: null,
      icon: null,
      sortOrder: null,
      hidden: null,
      groupName: to.name,
    }
    const dto = (names: string[]) =>
      SIDEBAR_TREE.filter((h) => names.includes(h.name)).map((h) => ({
        name: h.name,
        label: h.name,
        icon: "x",
        options: h.options.map((p) => ({ ...p, label: p.name, icon: "x" })),
      })) as unknown as SidebarDto
    const both = applySidebarOverrides(dto([from.name, to.name]), [o])
    expect(
      both.find((h) => h.name === to.name)!.options.map((p) => p.name)
    ).toContain(opt.name)
    expect(
      both.find((h) => h.name === from.name)?.options.map((p) => p.name) ?? []
    ).not.toContain(opt.name)
    const only = applySidebarOverrides(dto([from.name]), [o])
    expect(only[0]!.options.map((p) => p.name)).toContain(opt.name)
  })
})
