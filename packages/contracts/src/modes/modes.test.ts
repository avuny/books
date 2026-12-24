import { describe, expect, it } from "vitest"
import { MODULES } from "../modules/registry.js"
import { PRODUCT_MODULE_KEYS } from "../modules/product-modules.js"
import { SIDEBAR_TREE } from "../sidebar/constants.js"
import {
  GLOBAL_DESTINATION_IDS,
  MODE_IDS,
  MODE_MOBILE_PRIMARY_MAX,
} from "./constants.js"
import {
  findDestination,
  findMode,
  isDestinationReleased,
  isModeSelectable,
  mobilePrimaryDestinations,
  primaryDestinationFor,
  productOfDestination,
  releasedDestinations,
  resolveHome,
  selectableModes,
  validateModeRegistry,
} from "./derive.js"
import { APP_MODES, GLOBAL_DESTINATIONS } from "./registry.js"
import type { AppModeDef } from "./types.js"

describe("APP_MODES registry", () => {
  it("is structurally valid", () => {
    expect(validateModeRegistry()).toEqual([])
  })

  it("has exactly the stable mode ids, once each", () => {
    expect(APP_MODES.map((m) => m.id).sort()).toEqual([...MODE_IDS].sort())
    expect(GLOBAL_DESTINATIONS.map((g) => g.id).sort()).toEqual(
      [...GLOBAL_DESTINATION_IDS].sort()
    )
  })

  it("derives the suite from MODULES and always names a real product", () => {
    for (const m of APP_MODES)
      for (const d of m.destinations) {
        expect(PRODUCT_MODULE_KEYS).toContain(productOfDestination(d))
        expect(productOfDestination(d)).toBe(MODULES[d.module].product)
        expect("product" in d).toBe(false)
      }
  })

  it("accounts for every legacy sidebar option (mode or global)", () => {
    const placed = new Set<string>([
      ...APP_MODES.flatMap((m) => m.destinations.map((d) => d.module)),
      ...GLOBAL_DESTINATIONS.map((g) => g.module),
    ])
    for (const heading of SIDEBAR_TREE)
      for (const option of heading.options) {
        const key = Object.keys(MODULES).find(
          (k) =>
            k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()) ===
            option.name
        )!
        expect(
          placed.has(key),
          `sidebar option ${option.name} has no destination`
        ).toBe(true)
      }
  })

  it("keeps each legacy sidebar route as the destination route", () => {
    const routes = new Map(
      APP_MODES.flatMap((m) =>
        m.destinations.map((d) => [d.module + d.route, d])
      )
    )
    for (const heading of SIDEBAR_TREE)
      for (const option of heading.options) {
        const key = Object.keys(MODULES).find(
          (k) =>
            k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()) ===
            option.name
        )!
        const inMode = routes.has(key + option.path)
        const inGlobal = GLOBAL_DESTINATIONS.some(
          (g) => g.module === key && g.route === option.path
        )
        // accounting has no web page and sits in a planned mode with its sidebar path
        expect(inMode || inGlobal, `${option.name} ${option.path}`).toBe(true)
      }
  })

  it("gives each business resource at most one primary destination", () => {
    const seen = new Map<string, string>()
    for (const m of APP_MODES)
      for (const d of m.destinations)
        if (d.primaryForModule) {
          expect(seen.has(d.module), `${d.module} twice`).toBe(false)
          seen.set(d.module, d.id)
        }
    expect(primaryDestinationFor("item")?.mode.id).toBe("inventory")
    expect(primaryDestinationFor("sales_invoice")?.mode.id).toBe("sales")
    expect(primaryDestinationFor("nope")).toBeUndefined()
  })

  it("never lists more than five mobile primaries and none is ready yet", () => {
    for (const m of APP_MODES) {
      expect(m.mobilePrimaryDestinationIds.length).toBeLessThanOrEqual(
        MODE_MOBILE_PRIMARY_MAX
      )
      expect(mobilePrimaryDestinations(m)).toEqual([])
      expect(m.ready.mobile).toBe(false)
      for (const d of m.destinations) expect(d.ready.mobile).toBe(false)
    }
    for (const g of GLOBAL_DESTINATIONS) expect(g.ready.mobile).toBe(false)
    expect(selectableModes("mobile")).toEqual([])
  })

  it("keeps planned modes unavailable and POS closed to Viewer by default", () => {
    const accounting = findMode("accounting")!
    expect(accounting.status).toBe("planned")
    expect(isModeSelectable(accounting, "web")).toBe(false)
    expect(selectableModes("web").map((m) => m.id)).not.toContain("accounting")
    const pos = findMode("pos")!
    expect(pos.viewerDefaultAccess).toBe(false)
    expect(pos.layout).toBe("pos")
    expect(
      APP_MODES.filter((m) => m.id !== "pos").every(
        (m) => m.viewerDefaultAccess
      )
    ).toBe(true)
  })

  it("pins POS catalog/readiness truth: beta gate, web-ready, mobile not (#624 slice 0)", () => {
    // Criterion 6 (web/mobile readiness separate) and the readiness half
    // of criterion 1: POS stays out of the shipped catalog because the
    // mode is beta, not because its web pages are unready. Graduation
    // (beta -> ga) is the admission event; flipping either readiness
    // flag here must be a deliberate, reviewed change.
    const pos = findMode("pos")!
    expect(pos.status).toBe("beta")
    expect(pos.ready).toEqual({ web: true, mobile: false })
    expect(pos.destinations.map((d) => d.id)).toEqual([
      "pos.terminal",
      "pos.sale-history",
    ])
    for (const d of pos.destinations) {
      expect(d.ready, d.id).toEqual({ web: true, mobile: false })
      expect(d.offline, d.id).toBe("online_only")
    }
    expect(findDestination("pos.sale-history")?.permissionKeys).toEqual([
      "read:sales-invoice",
    ])
  })

  it("resolves a home that is a released destination", () => {
    for (const m of selectableModes("web")) {
      const home = resolveHome(m, "web")
      expect(home, m.id).toBeDefined()
      expect(home!.ready.web).toBe(true)
    }
    expect(findDestination("pos.terminal")?.permissionKeys).toEqual([
      "create:sales-order",
    ])
  })

  it("has en and ar text everywhere", () => {
    const texts: { en: string; ar: string }[] = []
    for (const m of APP_MODES) {
      texts.push(m.label, m.description, ...m.sections.map((s) => s.label))
      for (const d of m.destinations) texts.push(d.label)
    }
    for (const g of GLOBAL_DESTINATIONS) texts.push(g.label)
    for (const t of texts) {
      expect(t.en.trim().length).toBeGreaterThan(0)
      expect(t.ar.trim().length).toBeGreaterThan(0)
      expect(/[\u0600-\u06FF]/.test(t.ar)).toBe(true)
    }
  })
})

describe("per-platform readiness independence (#623 criterion 2)", () => {
  // Synthetic fixtures: no real mode/destination is mobile-ready yet.
  const base = APP_MODES.find((m) => m.id === "inventory")!
  const dest = (ready: { web: boolean; mobile: boolean }) => ({
    ...base.destinations[0]!,
    ready,
  })
  const modeWith = (
    modeReady: { web: boolean; mobile: boolean },
    destReady: { web: boolean; mobile: boolean }
  ): AppModeDef => {
    const d = dest(destReady)
    return {
      ...base,
      ready: modeReady,
      home: d.id,
      destinations: [d],
      mobilePrimaryDestinationIds: [d.id],
    }
  }

  it("a mobile-only destination is released on mobile and not on web, and vice versa", () => {
    const mobileOnly = dest({ web: false, mobile: true })
    expect(isDestinationReleased(mobileOnly, "mobile")).toBe(true)
    expect(isDestinationReleased(mobileOnly, "web")).toBe(false)
    const webOnly = dest({ web: true, mobile: false })
    expect(isDestinationReleased(webOnly, "web")).toBe(true)
    expect(isDestinationReleased(webOnly, "mobile")).toBe(false)
  })

  it("a mobile-only mode is selectable on mobile and not on web, and vice versa", () => {
    const mobileOnly = modeWith(
      { web: false, mobile: true },
      { web: false, mobile: true }
    )
    expect(isModeSelectable(mobileOnly, "mobile")).toBe(true)
    expect(isModeSelectable(mobileOnly, "web")).toBe(false)
    expect(releasedDestinations(mobileOnly, "mobile").map((d) => d.id)).toEqual(
      [mobileOnly.home]
    )
    expect(releasedDestinations(mobileOnly, "web")).toEqual([])
    expect(resolveHome(mobileOnly, "mobile")?.id).toBe(mobileOnly.home)
    expect(resolveHome(mobileOnly, "web")).toBeUndefined()
    expect(mobilePrimaryDestinations(mobileOnly).map((d) => d.id)).toEqual([
      mobileOnly.home,
    ])

    const webOnly = modeWith(
      { web: true, mobile: false },
      { web: true, mobile: false }
    )
    expect(isModeSelectable(webOnly, "web")).toBe(true)
    expect(isModeSelectable(webOnly, "mobile")).toBe(false)
    expect(releasedDestinations(webOnly, "web").map((d) => d.id)).toEqual([
      webOnly.home,
    ])
    expect(releasedDestinations(webOnly, "mobile")).toEqual([])
    expect(resolveHome(webOnly, "web")?.id).toBe(webOnly.home)
    expect(resolveHome(webOnly, "mobile")).toBeUndefined()
    expect(mobilePrimaryDestinations(webOnly)).toEqual([])
  })

  it("validateModeRegistry accepts a mobile-only mode and rejects a mobile-ready destination under a mobile-unready mode", () => {
    const mobileOnly = modeWith(
      { web: false, mobile: true },
      { web: false, mobile: true }
    )
    expect(validateModeRegistry([mobileOnly], [])).toEqual([])
    const mismatched = modeWith(
      { web: true, mobile: false },
      { web: false, mobile: true }
    )
    expect(
      validateModeRegistry([mismatched], [])
        .map((p) => p.problem)
        .join()
    ).toMatch(/destination is mobile-ready but the mode is not/)
  })
})

describe("validateModeRegistry catches mistakes", () => {
  const base = APP_MODES.find((m) => m.id === "inventory")!
  const problems = (m: AppModeDef) =>
    validateModeRegistry([m], []).map((p) => p.problem)

  it("duplicate destination id", () => {
    const d = base.destinations[0]!
    expect(
      problems({ ...base, destinations: [...base.destinations, d] }).join()
    ).toMatch(/duplicate destination id/)
  })

  it("permission from another resource", () => {
    const d = {
      ...base.destinations[0]!,
      permissionKeys: ["read:warehouse" as const],
    }
    expect(
      problems({
        ...base,
        destinations: [d, ...base.destinations.slice(1)],
      }).join()
    ).toMatch(/does not belong/)
  })

  it("unknown section, bad home and too many mobile primaries", () => {
    const d = { ...base.destinations[0]!, section: "nope" }
    const ids = base.destinations.map((x) => x.id)
    const out = problems({
      ...base,
      home: "inventory.missing",
      mobilePrimaryDestinationIds: ids.slice(0, 6),
      destinations: [d, ...base.destinations.slice(1)],
    }).join()
    expect(out).toMatch(/unknown section/)
    expect(out).toMatch(/home .* is not a destination/)
    expect(out).toMatch(/more than 5 mobile primaries/)
  })

  it("a planned mode cannot be ready, a pos layout cannot default to Viewer", () => {
    expect(problems({ ...base, status: "planned" }).join()).toMatch(
      /planned mode cannot/
    )
    expect(problems({ ...base, layout: "pos" }).join()).toMatch(/pos layout/)
  })

  it("missing Arabic label", () => {
    const d = { ...base.destinations[0]!, label: { en: "x", ar: " " } }
    expect(
      problems({
        ...base,
        destinations: [d, ...base.destinations.slice(1)],
      }).join()
    ).toMatch(/needs en and ar/)
  })
})
