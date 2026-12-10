import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import { capturesFrom } from "../src/lib/capture-coverage.ts"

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
 */
const HERE = dirname(fileURLToPath(import.meta.url))

const source = readFileSync(
  resolve(HERE, "../e2e/captures/ui.capture.ts"),
  "utf8"
)

describe("the capture list as it is written today", () => {
  it("parses without throwing, and finds every screen", () => {
    const parsed = capturesFrom(source)
    // Every screen in the list declares a slug, and the value may be a literal or a constant
    // declared once (#1291): matching only quoted literals counted two screens short once the
    // capture list took its slugs from EXTRA_CAPTURES.
    const declared = [
      ...source.matchAll(/^\s*slug:\s*(?:"|EXTRA_CAPTURES\.)/gm),
    ].length
    expect(parsed.screens).toHaveLength(declared)
    expect(parsed.screens.length).toBeGreaterThanOrEqual(12)
  })

  it("normalises every interpolation to the generated tree's form", () => {
    const parsed = capturesFrom(source)
    expect(parsed.screens).toContain("/organization/$orgId/workspace")
    expect(parsed.screens).toContain(
      "/organization/$orgId/warehouses/$warehouseId/locations"
    )
    for (const screen of parsed.screens) expect(screen).not.toContain("${")
  })
})
