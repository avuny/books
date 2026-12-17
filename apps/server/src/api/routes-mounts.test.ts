import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/**
 * #1684: the mount committed in routes.ts and the mount scripts/generate-routes.ts
 * derives for the same module must agree.
 *
 * The server build runs the generator before it writes the OpenAPI document, and the
 * web client is generated from that document — so the client calls the generator's
 * path. A server started from the committed source (the e2e server, `tsx src/...`)
 * answers the committed path. When the two disagreed for workspace (committed
 * `/organizations`, generated `/workspace`, because routes.config.json had no
 * override), the generated client called `/api/workspace/{orgId}/workspace` and the
 * committed server answered 404 "Route not found" — but only on runs where the build
 * cache restored the generated document without re-running the generator's rewrite
 * of routes.ts, which is what made the e2e failure intermittent.
 *
 * The generator's rule, mirrored here: routes.config.json override, else
 * "/" + camelCase(module folder).
 */
const routesSource = readFileSync(new URL("./routes.ts", import.meta.url), "utf8")
const overrides = JSON.parse(
  readFileSync(new URL("../../scripts/routes.config.json", import.meta.url), "utf8")
) as Record<string, string>

const camelCase = (moduleName: string) =>
  moduleName
    .split(/[-_]/)
    .map((word, i) => (i === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join("")

describe("route mounts", () => {
  it("commits the same mount the route generator derives for every module", () => {
    const moduleOf = new Map(
      [...routesSource.matchAll(/import \{ (\w+) \} from "\.\/modules\/([\w-]+)\/index\.js"/g)].map(
        (match) => [match[1], match[2]]
      )
    )
    const drift: string[] = []
    for (const match of routesSource.matchAll(/app\.route\("([^"]+)", (\w+)\)/g)) {
      const [, committedPath, identifier] = match
      const moduleName = moduleOf.get(identifier!)
      if (!moduleName) continue // not a module router (the health route)
      const generatedPath = overrides[moduleName] ?? `/${camelCase(moduleName)}`
      if (generatedPath !== committedPath)
        drift.push(
          `${moduleName}: committed ${committedPath}, generator derives ${generatedPath} ` +
            `(add "${moduleName}": "${committedPath}" to scripts/routes.config.json)`
        )
    }
    expect(drift).toEqual([])
  })
})
