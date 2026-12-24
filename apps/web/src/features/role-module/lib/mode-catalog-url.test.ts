import { describe, expect, it } from "vitest"

import specSource from "../../../../../server/openapi/openapi.json?raw"
import routeSource from "../../../../../server/src/api/modules/role/hono-routes/role-mode-catalog.route.ts?raw"
import moduleIndexSource from "../../../../../server/src/api/modules/role/hono-routes/index.ts?raw"

import { roleModeCatalogUrl } from "./mode-catalog-url"

/**
 * The path is checked against the server, not against itself.
 *
 * Two capture rounds answered 404 because the request was missing a segment, and a 404 renders as
 * an empty catalog, which looks like a data problem. A test that asserts the string the hook uses
 * would have passed both times. This one reads where the server declares the route, where the
 * module registers it, and what mount the API spec puts it under, then builds the expected URL from
 * those and compares.
 *
 * The sources come in as text through Vite's `?raw`, because this app's tsconfig carries no Node
 * types (`"types": ["vite/client"]`), and importing `node:fs` here broke the build job.
 */

const ORG_ID = "3f1c2b9e-0000-4000-8000-000000000001"

/** The mount the spec serves the role module under, taken from a sibling role operation. */
function specRoleMount() {
  const spec = JSON.parse(specSource) as { paths: Record<string, unknown> }
  const sibling = Object.keys(spec.paths).find((path) =>
    path.startsWith("/api/roles/organizations/")
  )
  if (!sibling)
    throw new Error("the spec has no /api/roles/organizations/ operation")
  const [mount] = sibling.split("/organizations/")
  return mount
}

/** The path the route module itself declares. */
function declaredRoutePath() {
  const match = routeSource.match(/path:\s*"([^"]*mode-catalog)"/)
  if (!match)
    throw new Error("role-mode-catalog.route.ts declares no mode-catalog path")
  return match[1]
}

describe("roleModeCatalogUrl", () => {
  it("is the mount the API spec serves the role module under, plus the route's own path", () => {
    const expected = `${specRoleMount()}${declaredRoutePath()}`.replace(
      "{orgId}",
      ORG_ID
    )
    expect(roleModeCatalogUrl(ORG_ID)).toBe(expected)
    // The shape it must have, so a spec change cannot quietly make both sides wrong the same way.
    expect(roleModeCatalogUrl(ORG_ID)).toBe(
      `/api/roles/organizations/${ORG_ID}/roles/permissions/mode-catalog`
    )
  })

  it("points at a route the role module actually registers", () => {
    expect(moduleIndexSource).toContain("roleModeCatalogRoute(deps)")
  })
})
