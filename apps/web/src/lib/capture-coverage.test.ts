import { describe, expect, it } from "vitest"

import {
  capturesFrom,
  coveredBy,
  coversFrom,
  isSurface,
  normalizeRoute,
  routesFrom,
  uncovered,
  uncoveredSurfaces,
  unphotographedFrom,
} from "./capture-coverage"

/**
 * The check that keeps the UI capture artifact honest (#965 follow-up): a pull request that adds a
 * route and does not add it to the capture list must fail the captures job instead of shipping
 * pictures of other screens.
 */

const tree = (paths: string[]) =>
  `export interface FileRoutesByFullPath {\n  fullPaths:\n${paths.map((p) => `    | '${p}'\n`).join("")}}\n`

const list = (screens: string[], exemptions: string[] = []) =>
  [
    ...screens.map(
      (s) =>
        `  { slug: "x", path: ({ orgId }) => \`${s.replace("$orgId", "${orgId}")}\` },`
    ),
    ...exemptions.map((p) => `  { prefix: "${p}", reason: "why not" },`),
  ].join("\n")

const many = (extra: string[]) => [
  "/",
  "/auth",
  "/invitations",
  "/user",
  "/organization/create",
  ...Array.from({ length: 20 }, (_, i) => `/organization/$orgId/r${i}`),
  ...extra,
]

describe("capture coverage", () => {
  it("normalises a route path so a generated path and a capture path compare", () => {
    expect(normalizeRoute("/organization/$orgId/settings/modules/")).toBe(
      "/organization/$orgId/settings/modules"
    )
    expect(normalizeRoute("/organization/:orgId/workspace")).toBe(
      "/organization/$orgId/workspace"
    )
    expect(normalizeRoute("/")).toBe("/")
  })

  it("reads the route paths out of the generated tree", () => {
    const routes = routesFrom(tree(many(["/organization/$orgId/workspace"])))
    expect(routes).toContain("/organization/$orgId/workspace")
    expect(routes).toContain("/auth")
    expect(routes).toHaveLength(26)
  })

  it("fails a route with neither a capture nor an exemption, and passes one with either", () => {
    const screens = ["/organization/$orgId", "/organization/$orgId/workspace"]
    const exemptions = ["/auth"]
    const parsed = capturesFrom(list(screens, exemptions))
    expect(parsed.screens).toEqual(screens)
    expect(parsed.exemptions).toEqual(exemptions)

    expect(
      uncovered({
        routes: ["/organization/$orgId/workspace", "/auth/sign-in"],
        screens,
        exemptions,
      })
    ).toEqual([])

    expect(
      uncovered({
        routes: [
          "/organization/$orgId/workspace",
          "/organization/$orgId/settings/billing",
        ],
        screens,
        exemptions,
      })
    ).toEqual(["/organization/$orgId/settings/billing"])
  })

  it("reads the three parameter shapes the capture list uses (#1231)", () => {
    const parsed = capturesFrom(
      [
        '  { slug: "a", path: ({ orgId }) => `/organization/${orgId}/workspace` },',
        '  { slug: "b", path: ({ orgId, warehouseId }) => `/organization/${orgId}/warehouses/${warehouseId}/locations` },',
        '  { slug: "c", path: (ctx: { orgId: string }) => `/organization/${orgId}/items` },',
      ].join("\n")
    )
    expect(parsed.screens).toEqual([
      "/organization/$orgId/workspace",
      "/organization/$orgId/warehouses/$warehouseId/locations",
      "/organization/$orgId/items",
    ])
    expect(
      capturesFrom(
        '  { slug: "d", path: ({ orgId }) => `/organization/${orgId}/items/${item.id}` },'
      ).screens
    ).toEqual(["/organization/$orgId/items/$id"])
  })

  it("normalises every interpolation, not only orgId", () => {
    const parsed = capturesFrom(
      [
        '  { slug: "a", path: ({ orgId, warehouseId }) => `/organization/${orgId}/warehouses/${warehouseId}/locations` },',
        '  { slug: "b", path: (ctx: { orgId: string }) => `/organization/${orgId}/items` },',
      ].join("\n")
    )
    expect(parsed.screens).toContain(
      "/organization/$orgId/warehouses/$warehouseId/locations"
    )
    expect(parsed.screens).toContain("/organization/$orgId/items")
  })

  it("refuses to pass when it cannot read the capture list at all", () => {
    expect(() => capturesFrom("const SCREENS = []")).toThrow(/capture list/)
  })

  it("refuses to pass when the route tree cannot be read", () => {
    expect(() =>
      routesFrom("export interface FileRoutesByFullPath {}")
    ).toThrow(/route tree/)
  })
})

/**
 * #1385: the check above judges the routes a pull request *adds*, so a change to an existing screen
 * that was never photographed is invisible to it - the shape of every case in that issue. These
 * prove the surface half: which files count, which globs cover them, and the ratchet that keeps the
 * backlog from failing every run.
 */
describe("capture coverage of rendered surfaces", () => {
  it("counts a rendered component as a surface and nothing else", () => {
    expect(isSurface("features/pos-sale-module/charge-failure.tsx")).toBe(true)
    expect(isSurface("routes/organization/$orgId/pos-sales/new.tsx")).toBe(true)
    expect(isSurface("features/pos-sale-module/charge-failure.test.tsx")).toBe(
      false
    )
    expect(isSurface("features/pos-sale-module/receipt.spec.tsx")).toBe(false)
    expect(isSurface("features/pos-sale-module/pos-sale-error.ts")).toBe(false)
    expect(isSurface("lib/capture-coverage.tsx")).toBe(false)
  })

  it("matches a declared glob against a file, `**` across directories and `*` within one", () => {
    expect(
      coveredBy("features/pos-sale-module/charge-failure.tsx", [
        "features/pos-sale-module/**",
      ])
    ).toBe(true)
    expect(
      coveredBy("features/pos-sale-module/a/b.tsx", [
        "features/pos-sale-module/**",
      ])
    ).toBe(true)
    expect(
      coveredBy("features/pos-sale-module/a/b.tsx", [
        "features/pos-sale-module/*.tsx",
      ])
    ).toBe(false)
    expect(
      coveredBy("features/pos-sale-module/new-sale.tsx", [
        "features/pos-sale-module/new-sale.tsx",
      ])
    ).toBe(true)
    expect(
      coveredBy("features/pos-sale-module/new-sale.tsx", [
        "features/pos-sale-modulex/**",
      ])
    ).toBe(false)
  })

  it("reads the `covers:` globs the entries declare", () => {
    const source = [
      "export const SCREENS = [",
      '  { slug: "pos-receipt", path: () => "/x", covers: ["features/pos-sale-module/receipt.tsx"] },',
      "]",
      "export const EXTRA_CAPTURES = {",
      '  posChargeError: { screen: "pos-charge-error", covers: [',
      '    "features/pos-sale-module/charge-failure.tsx",',
      '    "features/pos-sale-module/new-sale.tsx",',
      "  ] },",
      "}",
    ].join("\n")
    expect(coversFrom(source)).toEqual([
      "features/pos-sale-module/receipt.tsx",
      "features/pos-sale-module/charge-failure.tsx",
      "features/pos-sale-module/new-sale.tsx",
    ])
  })

  it("reads the written exemptions on the surface side", () => {
    const source =
      'export const UNPHOTOGRAPHED = [{ glob: "features/audit-log/**", reason: "no seeded org" }]'
    expect(unphotographedFrom(source)).toEqual(["features/audit-log/**"])
  })

  it("judges an added surface in a module nobody mapped, and names it", () => {
    expect(
      uncoveredSurfaces({
        added: ["features/unmapped-module/new-screen.tsx"],
        modified: [],
        covers: ["features/pos-sale-module/**"],
        exempt: [],
      })
    ).toEqual(["features/unmapped-module/new-screen.tsx"])
  })

  it("judges a changed surface only in a directory that is already mapped", () => {
    const covers = ["features/pos-sale-module/new-sale.tsx"]
    expect(
      uncoveredSurfaces({
        added: [],
        modified: ["features/pos-sale-module/charge-failure.tsx"],
        covers,
        exempt: [],
      })
    ).toEqual(["features/pos-sale-module/charge-failure.tsx"])
    // A module nobody has mapped is backlog, not this pull request's failure.
    expect(
      uncoveredSurfaces({
        added: [],
        modified: ["features/never-mapped-module/screen.tsx"],
        covers,
        exempt: [],
      })
    ).toEqual([])
  })

  it("passes a surface an entry covers or a written exemption names", () => {
    const covers = ["features/pos-sale-module/**"]
    expect(
      uncoveredSurfaces({
        added: ["features/pos-sale-module/charge-failure.tsx"],
        modified: [],
        covers,
        exempt: [],
      })
    ).toEqual([])
    expect(
      uncoveredSurfaces({
        added: ["features/pos-sale-module/charge-failure.tsx"],
        modified: [],
        covers: [],
        exempt: ["features/pos-sale-module/**"],
      })
    ).toEqual([])
  })

  it("ignores tests and plain modules entirely", () => {
    expect(
      uncoveredSurfaces({
        added: [
          "features/pos-sale-module/charge-failure.test.tsx",
          "features/pos-sale-module/pos-sale-error.ts",
        ],
        modified: [],
        covers: ["features/pos-sale-module/**"],
        exempt: [],
      })
    ).toEqual([])
  })
})
