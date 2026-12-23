import { describe, expect, it } from "vitest"
import { routesExportsFromIndexSource } from "./generate-routes.js"

/**
 * #1921: a module may export more than one router (inventory-costing exports
 * inventoryCostingRoutes and inventoryCostingReportRoutes). The generator
 * used to register only the first, so regeneration silently dropped the
 * second mount and its OpenAPI paths. These fixtures pin the collection rule
 * independently of any real module staying shaped that way.
 */
describe("routesExportsFromIndexSource", () => {
  it("collects every router instance a module exports, in declaration order", () => {
    const source = [
      'export { widgetRoutes, createWidgetRoutes } from "./hono-routes/index.js"',
      'export { widgetReportRoutes } from "./reports/reports.routes.js"',
    ].join("\n")
    expect(routesExportsFromIndexSource(source)).toEqual([
      "widgetRoutes",
      "widgetReportRoutes",
    ])
  })

  it("never registers a create*Routes factory beside an instance", () => {
    const source =
      'export { createWidgetRoutes, widgetRoutes } from "./hono-routes/index.js"'
    expect(routesExportsFromIndexSource(source)).toEqual(["widgetRoutes"])
  })

  it("falls back to the factory when a module exports nothing else", () => {
    const source =
      'export { createWidgetRoutes } from "./hono-routes/index.js"'
    expect(routesExportsFromIndexSource(source)).toEqual([
      "createWidgetRoutes",
    ])
  })

  it("returns nothing for a module with no routes export", () => {
    const source = 'export { widgetService } from "./deps.js"'
    expect(routesExportsFromIndexSource(source)).toEqual([])
  })
})
