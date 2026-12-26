import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import {
  capturesFrom,
  coversFrom,
  normalizeRoute,
  uncoveredSurfaces,
  unphotographedFrom,
} from "../src/lib/capture-coverage.ts"
import {
  EMPTY_STATE_SIBLINGS,
  EXTRA_CAPTURES,
  GROUP_SCREENS,
  LOCALE_PROBE_COMBOS,
  SCREENS,
  expectedFiles,
} from "../e2e/captures/capture-list.ts"

/**
 * The parser, run against the real capture list on disk (#1231).
 *
 * The fixture tests in `src/lib/capture-coverage.test.ts` prove the shapes it accepts; this one
 * proves the file the captures job actually reads still parses. That distinction is the whole
 * defect: the fixtures were written in the parser's own shape, so they stayed green while the real
 * list, written `path: ({ orgId }) =>`, threw "read no screens from the capture list" and killed
 * every label-triggered capture run before it took a picture.
 *
 * It lives here rather than beside the parser because it needs `node:fs`, and the app's tsconfig has
 * no Node types by design; the same reason `scripts/capture-coverage.ts` is a separate CLI.
 *
 * What it checks is identity, not a count (#1291). The screens are declared in
 * `e2e/captures/capture-list.ts` and imported here, so this compares what the parser reads out of
 * that file with the declarations themselves. Nothing counts quoted strings beside the list, which
 * is how the old check went red on a complete list the moment a second declaration appeared.
 */
const HERE = dirname(fileURLToPath(import.meta.url))

const list = readFileSync(
  resolve(HERE, "../e2e/captures/capture-list.ts"),
  "utf8"
)
const captureFile = readFileSync(
  resolve(HERE, "../e2e/captures/ui.capture.ts"),
  "utf8"
)

/** What each declared screen's `path` builds, in the generated tree's own `$name` form. */
const declaredPaths = SCREENS.map((screen) =>
  normalizeRoute(screen.path({ orgId: "$orgId", warehouseId: "$warehouseId" }))
)

describe("the capture list as it is written today", () => {
  it("parses without throwing, and finds exactly the declared screens", () => {
    const parsed = capturesFrom(list)
    expect(parsed.screens.length).toBeGreaterThanOrEqual(12)
    // Same screens, in the same order, as the declarations: a screen added to the list and not
    // declared, or declared and not listed, fails here by path instead of by arithmetic.
    expect(parsed.screens).toEqual(declaredPaths)
  })

  it("normalises every interpolation to the generated tree's form", () => {
    const parsed = capturesFrom(list)
    expect(parsed.screens).toContain("/organization/$orgId/workspace")
    expect(parsed.screens).toContain(
      "/organization/$orgId/warehouses/$warehouseId/locations"
    )
    for (const screen of parsed.screens) expect(screen).not.toContain("${")
  })

  it("keeps the capture file free of a second list of screens", () => {
    // The guard for #1291: a screen is declared in capture-list.ts. A slug or a route written into
    // the capture file again is a second list of the same truth, and that is the defect this check
    // and the artifact index both grew out of.
    expect(
      [...captureFile.matchAll(/^\s*slug:\s*"/gm)].length,
      "a slug literal is declared in ui.capture.ts: declare the screen in capture-list.ts"
    ).toBe(0)
    expect(
      [
        ...captureFile.matchAll(
          /path:\s*\(\{[^}]*\}\)\s*=>\s*`\/organization/gm
        ),
      ].length,
      "a routed path is declared in ui.capture.ts: declare the screen in capture-list.ts"
    ).toBe(0)
    // Every extra the file captures comes from the constant, and every key in it is used.
    const referenced = [
      ...new Set(
        [...captureFile.matchAll(/EXTRA_CAPTURES\.(\w+)/g)].map(
          (match) => match[1]!
        )
      ),
    ].sort()
    expect(referenced).toEqual(Object.keys(EXTRA_CAPTURES).sort())
  })

  it("puts every routed screen in exactly one capture group", () => {
    // A screen in SCREENS but in no group is never photographed: the split gave each group its own
    // account, so nothing sweeps the leftovers. #1284 added five screens to a list the groups had
    // been written against and the artifact came back 40 images short; this catches it before a run.
    const grouped = Object.values(GROUP_SCREENS).flatMap((screens) => [
      ...screens,
    ])
    const declared = SCREENS.map((screen) => screen.slug)
    expect([...grouped].sort()).toEqual([...declared].sort())
    expect(new Set(grouped).size, "a screen is captured by two groups").toBe(
      grouped.length
    )
  })

  /**
   * #2185: #2178 moved the five sales-document lists onto an organization seeded with one of each
   * document, so each was photographed populated and never empty - and a change to an empty state
   * had no picture. The artifact stayed green through all of it. This holds the pair as the unit:
   * the populated screen, its `-empty` sibling, and that sibling on the default organization, which
   * is the one kept empty on purpose. An `orgId` on an `-empty` screen would photograph the seeded
   * organization again and prove nothing, so that is asserted too rather than left to review.
   */
  it("photographs every sales-document list empty as well as populated (#2185)", () => {
    const slugs = SCREENS.map((screen) => screen.slug)
    for (const [populated, empty] of Object.entries(EMPTY_STATE_SIBLINGS)) {
      expect(slugs, `${populated} must be photographed`).toContain(populated)
      expect(slugs, `${empty} must be declared`).toContain(empty)
      expect(
        [...GROUP_SCREENS.documents],
        `${empty} must be in the documents group, or nothing shoots it`
      ).toContain(empty)
      const screen = SCREENS.find((candidate) => candidate.slug === empty)
      expect(
        screen?.orgId,
        `${empty} must default to the empty organization`
      ).toBeUndefined()
      // Eight files per screen: en/ar x light/dark x desktop/mobile.
      expect(
        expectedFiles.filter((file) => file.endsWith(`-${empty}.png`)),
        `${empty} must produce its full combination set`
      ).toHaveLength(8)
    }
  })

  it("keeps the locale probe able to prove a locale fix (#1756)", () => {
    // The probe is the one combination whose browser locale differs from its interface
    // language; if that ever stops being true the frame is green on unfixed code again,
    // which is the defect #1756 exists to close. The expected set must also carry the
    // probe's file exactly once, under a name no matrix combination can collide with.
    expect(LOCALE_PROBE_COMBOS.length).toBeGreaterThan(0)
    for (const combo of LOCALE_PROBE_COMBOS) {
      expect(combo.browserLocale).toBeDefined()
      const derived = combo.locale === "ar" ? "ar" : "en-US"
      expect(combo.browserLocale).not.toBe(derived)
      expect(combo.browserLocale!.startsWith(combo.locale)).toBe(false)
    }
    const probeFiles = expectedFiles.filter((file) =>
      file.includes(EXTRA_CAPTURES.inventoryAdjustmentsLocaleProbe.screen)
    )
    expect(probeFiles).toEqual([
      "ar-light-desktop-inventory-adjustments-locale-probe.png",
    ])
    expect(new Set(expectedFiles).size).toBe(expectedFiles.length)
  })
})

/**
 * #1385, against the file as it is written today: the POS module declares `covers:` globs, so a
 * change to one of its screens is judged and a new unphotographed screen in it fails. This is the
 * case the issue is about - #1899 changed `charge-failure.tsx` and the artifact never saw it.
 */
describe("the surfaces the real capture list maps", () => {
  const covers = coversFrom(list)
  const exempt = unphotographedFrom(captureFile)

  it("maps the POS screens to the files that render them", () => {
    expect(covers).toContain("features/pos-sale-module/charge-failure.tsx")
    expect(covers).toContain("features/pos-sale-module/new-sale.tsx")
    expect(covers).toContain("features/pos-sale-module/sale-history.tsx")
    expect(covers).toContain("features/pos-sale-module/receipt.tsx")
  })

  it("passes the change #1899 made, now that the panel is mapped", () => {
    expect(
      uncoveredSurfaces({
        added: ["features/pos-sale-module/charge-failure.tsx"],
        modified: [],
        covers,
        exempt,
      })
    ).toEqual([])
  })

  it("fails a new screen added to a module that is already mapped", () => {
    expect(
      uncoveredSurfaces({
        added: ["features/pos-sale-module/refund-panel.tsx"],
        modified: [],
        covers,
        exempt,
      })
    ).toEqual(["features/pos-sale-module/refund-panel.tsx"])
  })

  it("leaves a module nobody has mapped as backlog, not a red run", () => {
    expect(
      uncoveredSurfaces({
        added: [],
        modified: ["features/unmapped-module/screen.tsx"],
        covers,
        exempt,
      })
    ).toEqual([])
  })
})
