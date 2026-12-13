import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import { roleModeCatalogUrl } from "./mode-catalog-url"

/**
 * The path is checked against the server, not against itself.
 *
 * Two capture rounds answered 404 because the request was missing a segment, and a 404 renders as
 * an empty catalog, which looks like a data problem. A test that asserts the string the hook uses
 * would have passed both times. This one reads where the server declares the route, where the
 * module registers it, and what mount the API spec puts it under, then builds the expected URL from
 * those and compares.
 */

const ORG_ID = "3f1c2b9e-0000-4000-8000-000000000001"

function repoFile(relative: string) {
  let dir = dirname(fileURLToPath(import.meta.url))
  for (;;) {
    if (existsSync(join(dir, "apps/server/openapi/openapi.json"))) {
      return readFileSync(join(dir, relative), "utf8")
    }
    const parent = dirname(dir)
    if (parent === dir) throw new Error("repo root not found from " + import.meta.url)
    dir = parent
  }
}

/** The mount the spec serves the role module under, taken from a sibling role operation. */
function specRoleMount() {
  const spec = JSON.parse(repoFile("apps/server/openapi/openapi.json")) as {
    paths: Record<string, unknown>
  }
  const sibling = Object.keys(spec.paths).find((path) =>
    path.startsWith("/api/roles/organizations/")
  )
  if (!sibling) throw new Error("the spec has no /api/roles/organizations/ operation")
  const [mount] = sibling.split("/organizations/")
  return mount
}

/** The path the route module itself declares. */
function declaredRoutePath() {
  const source = repoFile(
    "apps/server/src/api/modules/role/hono-routes/role-mode-catalog.route.ts"
  )
  const match = source.match(/path:\s*"([^"]*mode-catalog)"/)
  if (!match) throw new Error("role-mode-catalog.route.ts declares no mode-catalog path")
  return match[1]
}

describe("roleModeCatalogUrl", () => {
  it("is the mount the API spec serves the role module under, plus the route's own path", () => {
    const expected = `${specRoleMount()}${declaredRoutePath()}`.replace("{orgId}", ORG_ID)
    expect(roleModeCatalogUrl(ORG_ID)).toBe(expected)
    // The shape it must have, so a future spec change cannot quietly make both sides wrong in
    // the same way: absolute from the API prefix, module mount, then the route's own segments.
    expect(roleModeCatalogUrl(ORG_ID)).toBe(
      `/api/roles/organizations/${ORG_ID}/roles/permissions/mode-catalog`
    )
  })

  it("points at a route the role module actually registers", () => {
    const index = repoFile("apps/server/src/api/modules/role/hono-routes/index.ts")
    expect(index).toContain("roleModeCatalogRoute(deps)")
  })
})
