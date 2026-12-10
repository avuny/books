import { describe, expect, it } from "vitest"

import { capturesFrom, normalizeRoute, routesFrom, uncovered } from "./capture-coverage"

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
      (s) => `  { slug: "x", path: (orgId: string) => \`${s.replace("$orgId", "${orgId}")}\` },`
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
    expect(normalizeRoute("/organization/:orgId/workspace")).toBe("/organization/$orgId/workspace")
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
        routes: ["/organization/$orgId/workspace", "/organization/$orgId/settings/billing"],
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
      capturesFrom('  { slug: "d", path: ({ orgId }) => `/organization/${orgId}/items/${item.id}` },')
        .screens
    ).toEqual(["/organization/$orgId/items/$id"])
  })

  it("normalises every interpolation, not only orgId", () => {
    const parsed = capturesFrom(
      [
        '  { slug: "a", path: ({ orgId, warehouseId }) => `/organization/${orgId}/warehouses/${warehouseId}/locations` },',
        '  { slug: "b", path: (ctx: { orgId: string }) => `/organization/${orgId}/items` },',
      ].join("\n")
    )
    expect(parsed.screens).toContain("/organization/$orgId/warehouses/$warehouseId/locations")
    expect(parsed.screens).toContain("/organization/$orgId/items")
  })

  it("refuses to pass when it cannot read the capture list at all", () => {
    expect(() => capturesFrom("const SCREENS = []")).toThrow(/capture list/)
  })

  it("refuses to pass when the route tree cannot be read", () => {
    expect(() => routesFrom("export interface FileRoutesByFullPath {}")).toThrow(/route tree/)
  })
})
